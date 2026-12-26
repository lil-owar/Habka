// A free board of cards and arrows for one project.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  Background, ConnectionMode, Controls, Handle, MarkerType, NodeResizer, NodeToolbar, Position, ReactFlow, ReactFlowProvider,
  addEdge, getNodesBounds, getViewportForBounds, useEdgesState, useNodesState, useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng } from 'html-to-image'
import { Asset, BoardFull, DocMeta, assetUrl, bridge, store } from '../lib/api'
import { ranges } from '../lib/find.js'
import { importImage, pickImages } from '../lib/images'
import { Popover, RenameInput } from './ui'
import { Icon } from './icons'
import { count, errorText, language, t } from '../lib/i18n'

const Pages = createContext<{ docs: DocMeta[]; open: (id: string) => void; fail: (e: unknown) => void; lang?: string }>({ docs: [], open: () => {}, fail: () => {} })
const TINTS = ['', 'red', 'amber', 'green', 'blue', 'violet']

function Card({ id, selected, data, className = '', children, onDoubleClick, tools }: any) {
  useContext(Pages)
  const flow = useReactFlow()
  return (
    <div className={`card ${data.tint ? `tint-${data.tint}` : ''} ${className}`} onDoubleClick={onDoubleClick}>
      <NodeResizer isVisible={selected} minWidth={120} minHeight={60} />
      <NodeToolbar isVisible={selected} className="card-tools">
        {TINTS.map((tint) => <button type="button" key={tint} className={`dot tint-${tint}`} title={t(tint || 'No colour')} aria-label={t(tint || 'No colour')}
          onClick={() => flow.updateNodeData(id, { tint })} />)}
        {tools}
        <button type="button" className="remove" onClick={() => flow.deleteElements({ nodes: [{ id }] })}>{t('Delete')}</button>
      </NodeToolbar>
      {children}
      {([['t', Position.Top], ['r', Position.Right], ['b', Position.Bottom], ['l', Position.Left]] as const).map(([h, p]) => <Handle key={h} id={h} type="source" position={p} />)}
    </div>
  )
}

function TextCard(props: any) {
  useContext(Pages)
  const flow = useReactFlow()
  const [editing, setEditing] = useState(!props.data.text)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (editing) setTimeout(() => ref.current?.focus(), 30) }, [editing])
  return (
    <Card {...props} onDoubleClick={() => setEditing(true)}>
      {editing
        ? <textarea ref={ref} className="nodrag nowheel" dir="auto" value={props.data.text} placeholder={t('Write…')}
            onChange={(e) => flow.updateNodeData(props.id, { text: e.target.value })} onBlur={() => setEditing(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(false) } }} />
        : <div className="card-text" dir="auto">{props.data.text || <em>{t('Double-click to write')}</em>}</div>}
    </Card>
  )
}

function ImageCard(props: any) {
  return <Card {...props} className="picture"><img src={assetUrl(props.data.assetId)} alt="" draggable={false} /></Card>
}

function PageCard(props: any) {
  const { docs, open } = useContext(Pages)
  const doc = docs.find((d) => d.id === props.data.documentId)
  return (
    <Card {...props} className="page-card" onDoubleClick={() => doc && open(doc.id)}>
      <small>{doc ? t(doc.docType) : t('Page removed')}</small>
      <strong dir="auto">{doc?.title ?? '—'}</strong>
      {doc && <small>{count(doc.wordCount, 'word')} · {t('double-click to open')}</small>}
    </Card>
  )
}

const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

function PdfCard(props: any) {
  const { fail } = useContext(Pages)
  const open = () => { bridge.openPdf(props.data.assetId).catch(fail) }
  return (
    <Card {...props} className="file-card" onDoubleClick={open}>
      <small>PDF{props.data.size ? ` · ${size(props.data.size)}` : ''}</small>
      <strong dir="auto" title={props.data.name}>{props.data.name}</strong>
      <button type="button" className="open nodrag" onClick={open}>{t('Open file')}</button>
    </Card>
  )
}

function LinkCard(props: any) {
  const flow = useReactFlow()
  const { fail } = useContext(Pages)
  const [naming, setNaming] = useState(false)
  const open = () => { bridge.openLink(props.data.url).catch(fail) }
  return (
    <Card {...props} className="file-card" onDoubleClick={open} tools={<button type="button" className="remove" onClick={() => setNaming(true)}>{t('Rename')}</button>}>
      <small>{t('Link · {host}', { host: host(props.data.url) })}</small>
      {naming
        ? <RenameInput value={props.data.title || host(props.data.url)} onDone={(title) => { setNaming(false); if (title) flow.updateNodeData(props.id, { title }) }} />
        : <strong dir="auto" title={props.data.url}>{props.data.title || host(props.data.url)}</strong>}
      <button type="button" className="open nodrag" onClick={open}>{t('Open in browser')}</button>
    </Card>
  )
}

const nodeTypes = { text: TextCard, image: ImageCard, page: PageCard, pdf: PdfCard, link: LinkCard }

// "example.com/page" is what people type; anything but the web is refused.
function webAddress(text: string) {
  const raw = text.trim()
  if (!raw || /\s/.test(raw)) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch { return null }
}

const pickPdfs = () => new Promise<File[]>((resolve) => {
  const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: 'application/pdf,.pdf' })
  input.onchange = () => resolve([...(input.files ?? [])])
  input.click()
})

const hitClass = (current: boolean) => current ? 'hit current' : 'hit'

// Only what belongs to the board is stored, never selection or drag state.
const clean = (nodes: any[], edges: any[]) => ({
  nodes: nodes.map(({ id, type, position, data, width, height }) => ({ id, type, position, data, width, height })),
  edges: edges.map(({ id, source, target, sourceHandle, targetHandle, label }) => ({ id, source, target, sourceHandle, targetHandle, label })),
})

interface Props {
  board: BoardFull; docs: DocMeta[]; theme: 'light' | 'dark'
  onChange: (data: () => object) => void; onOpenPage: (id: string) => void; onError: (m: string) => void
}

function Desk({ board, docs, theme, onChange, onOpenPage, onError }: Props) {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>(board.data.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>(board.data.edges)
  const [images, setImages] = useState<Asset[]>([])
  const [labelling, setLabelling] = useState<{ id: string; x: number; y: number; text: string } | null>(null)
  const [finding, setFinding] = useState<{ query: string; index: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const findInput = useRef<HTMLInputElement>(null)
  const flow = useReactFlow()
  const wrap = useRef<HTMLDivElement>(null)
  const viewport = useRef(board.data.viewport ?? { x: 0, y: 0, zoom: 1 })
  const latest = useRef({ nodes, edges })
  latest.current = { nodes, edges }
  const history = useRef<{ nodes: any[]; edges: any[] }[]>([])
  const snapshot = useCallback(() => ({ ...clean(latest.current.nodes, latest.current.edges), viewport: viewport.current }), [])
  const stored = useRef(JSON.stringify(clean(board.data.nodes, board.data.edges)))

  useEffect(() => {
    const now = JSON.stringify(clean(nodes, edges))
    if (now === stored.current) return
    stored.current = now
    onChange(snapshot)
  }, [nodes, edges])

  useEffect(() => {
    const undo = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyZ' || /INPUT|TEXTAREA/.test((e.target as Element).tagName)) return
      const last = history.current.pop()
      if (last) { setNodes(last.nodes); setEdges(last.edges) }
    }
    window.addEventListener('keydown', undo)
    return () => window.removeEventListener('keydown', undo)
  }, [])

  // Search: cards by what is written on them, arrows by their labels.
  const written = (n: any) => {
    const page = n.type === 'page' && docs.find((d) => d.id === n.data.documentId)
    return [n.data.text, n.data.title, n.data.url, n.data.name, page && page.title].filter(Boolean).join('\n')
  }
  const hits = !finding?.query ? [] : [
    ...nodes.filter((n: any) => ranges(written(n), finding.query).length).map((n: any) => ({ id: n.id, ends: [n.id] })),
    ...edges.filter((e: any) => ranges(String(e.label ?? ''), finding.query).length).map((e: any) => ({ id: e.id, ends: [e.source, e.target] })),
  ]
  const at = hits.length ? (((finding!.index % hits.length) + hits.length) % hits.length) : 0
  const current = hits[at]
  useEffect(() => {
    if (current) flow.fitView({ nodes: current.ends.map((id) => ({ id })), maxZoom: 1.2, padding: 0.3, duration: 250 })
      .then(() => { viewport.current = flow.getViewport() })
  }, [current?.id, finding?.query])

  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyF') return
      e.preventDefault()
      setFinding((f) => f ?? { query: '', index: 0 })
      findInput.current?.select()
    }
    window.addEventListener('keydown', open)
    return () => window.removeEventListener('keydown', open)
  }, [])

  // The whole board as one picture, whatever part of it is on screen.
  async function exportPicture() {
    if (!nodes.length) return onError(t('There is nothing on this canvas yet.'))
    setExporting(true)
    try {
      const box = getNodesBounds(nodes)
      const width = Math.ceil(box.width) + 160, height = Math.ceil(box.height) + 160
      const scale = Math.min(1, 6000 / Math.max(width, height))
      const [w, h] = [Math.round(width * scale), Math.round(height * scale)]
      const view = getViewportForBounds(box, w, h, 0.01, 1, 0)
      await new Promise((done) => setTimeout(done, 50)) // selection outlines are hidden first
      const layer = wrap.current!.querySelector<HTMLElement>('.react-flow__viewport')!
      const data = await toPng(layer, {
        width: w, height: h, pixelRatio: Math.min(2, 8000 / Math.max(w, h)),
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        style: { width: `${w}px`, height: `${h}px`, transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` },
        filter: (el) => !(el as Element).classList?.contains('react-flow__handle') && !(el as Element).classList?.contains('react-flow__resize-control') && !(el as Element).classList?.contains('open'),
      })
      const bytes = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0)).buffer
      const path = await bridge.savePicture({ name: board.title, bytes })
      if (path) onError(t('Saved the canvas to {path}', { path }))
    } catch (e) { onError(t('Could not save the picture: {why}', { why: (e as Error)?.message ? errorText(e) : t('a picture on the canvas could not be read') })) }
    finally { setExporting(false) }
  }

  // The free spot nearest the middle of the view, so new cards do not pile up.
  const freeSpot = (width: number, height: number) => {
    const box = wrap.current!.getBoundingClientRect()
    const mid = flow.screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    const clear = (x: number, y: number) => latest.current.nodes.every((n: any) =>
      x + width + 16 < n.position.x || n.position.x + (n.width ?? 220) + 16 < x || y + height + 16 < n.position.y || n.position.y + (n.height ?? 130) + 16 < y)
    for (let ring = 0; ring < 8; ring++) {
      for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
        const x = mid.x - width / 2 + dx * 140, y = mid.y - height / 2 + dy * 100
        const from = flow.screenToFlowPosition({ x: box.x, y: box.y }), to = flow.screenToFlowPosition({ x: box.right, y: box.bottom })
        const visible = x >= from.x && y >= from.y && x + width <= to.x && y + height <= to.y
        if (visible && clear(x, y)) return { x, y }
      }
    }
    return { x: mid.x, y: mid.y }
  }
  const add = (type: string, data: object, position?: { x: number; y: number }, width = 220, height = 130) =>
    setNodes((all) => [...all, { id: crypto.randomUUID(), type, position: position ?? freeSpot(width, height), data, width, height }])
  const addImage = (a: Asset) => add('image', { assetId: a.id }, undefined, 260, Math.round(260 * (a.height || 1) / (a.width || 1)))

  return (
    <Pages.Provider value={{ docs, open: onOpenPage, lang: language(), fail: (e) => onError(errorText(e)) }}>
      <div className={`board ${exporting ? 'exporting' : ''}`}>
        <div className="board-bar">
          <h2 dir="auto">{board.title}</h2>
          <span className="spacer" />
          <button type="button" className="text-action" onClick={() => add('text', { text: '' })}>{t('+ Card')}</button>
          <span onMouseDown={() => { store.listReferences(board.projectId).then(setImages) }}>
            <Popover label={t('+ Image')} title={t('Add an image')} align="right">
              {(close) => <>
                <button type="button" onClick={async () => {
                  close()
                  for (const file of await pickImages()) {
                    try { addImage(await importImage(board.projectId, file, true)) }
                    catch (e) { onError(t('Could not add {name}: {why}', { name: file.name, why: errorText(e) })) }
                  }
                }}>{t('From a file…')}</button>
                {!!images.length && <><hr /><div className="pick">{images.map((a) =>
                  <button type="button" key={a.id} title={a.caption || a.name} onClick={() => { close(); addImage(a) }}><img src={assetUrl(a.id)} alt={a.name} /></button>)}</div></>}
              </>}
            </Popover>
          </span>
          <Popover label={t('+ Page')} title={t('Add one of your pages')} align="right">
            {(close) => <>
              {docs.filter((d) => d.kind === 'document').map((d) => <button type="button" dir="auto" key={d.id} onClick={() => { close(); add('page', { documentId: d.id }, undefined, 220, 100) }}>{d.title}</button>)}
              {!docs.some((d) => d.kind === 'document') && <p>{t('No pages yet.')}</p>}
            </>}
          </Popover>
          <button type="button" className="text-action" onClick={async () => {
            for (const file of await pickPdfs()) {
              try {
                const pdf = await store.importPdf({ projectId: board.projectId, bytes: await file.arrayBuffer(), name: file.name })
                add('pdf', { assetId: pdf.id, name: pdf.name, size: pdf.size }, undefined, 240, 120)
              } catch (e) { onError(t('Could not add {name}: {why}', { name: file.name, why: errorText(e) })) }
            }
          }}>{t('+ PDF')}</button>
          <Popover label={t('+ Link')} title={t('Add a web link')} align="right">
            {(close) => <form className="link-form" onSubmit={(e) => {
              e.preventDefault()
              const url = webAddress(String(new FormData(e.currentTarget).get('url')))
              if (!url) return onError(t('Write a web address, such as example.com'))
              close()
              add('link', { url, title: '' }, undefined, 240, 120)
            }}>
              <input name="url" autoFocus dir="ltr" placeholder="https://…" aria-label={t('Web address')} />
              <button type="submit" className="text-action">{t('Add')}</button>
            </form>}
          </Popover>
          <button type="button" className="tool" title={t('Search this canvas (Ctrl/⌘ F)')} aria-label={t('Search canvas')} onClick={() => setFinding((f) => f ? null : { query: '', index: 0 })}><Icon name="search" /></button>
          <button type="button" className="text-action" disabled={exporting} onClick={exportPicture}>{t(exporting ? 'Saving…' : 'Export image')}</button>
        </div>
        {finding && <div className="findbar" role="search"><div>
          <input ref={findInput} autoFocus dir="auto" aria-label={t('Search canvas')} placeholder={t('Search this canvas')} value={finding.query}
            onChange={(e) => setFinding({ query: e.target.value, index: 0 })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.stopPropagation(); setFinding(null) }
              if (e.key === 'Enter') setFinding({ ...finding, index: at + (e.shiftKey ? -1 : 1) })
            }} />
          <output aria-live="polite">{finding.query ? hits.length ? t('{n} of {total}', { n: at + 1, total: hits.length }) : t('No matches') : ''}</output>
          <button type="button" className="tool" aria-label={t('Previous match')} disabled={!hits.length} onClick={() => setFinding({ ...finding, index: at - 1 })}>↑</button>
          <button type="button" className="tool" aria-label={t('Next match')} disabled={!hits.length} onClick={() => setFinding({ ...finding, index: at + 1 })}>↓</button>
          <button type="button" className="tool" aria-label={t('Close search')} onClick={() => setFinding(null)}>×</button>
        </div></div>}
        <div className="board-surface" ref={wrap}
          onDoubleClick={(e) => {
            if ((e.target as Element).classList.contains('react-flow__pane')) add('text', { text: '' }, flow.screenToFlowPosition({ x: e.clientX - 20, y: e.clientY - 20 }))
          }}>
          <ReactFlow
            ariaLabelConfig={{
              'controls.ariaLabel': t('Zoom controls'), 'controls.zoomIn.ariaLabel': t('Zoom in'), 'controls.zoomOut.ariaLabel': t('Zoom out'), 'controls.fitView.ariaLabel': t('Show everything'),
              'node.a11yDescription.default': t('Press Enter to select a card, arrows to move it, Delete to remove it.'), 'edge.a11yDescription.default': t('Press Enter to select an arrow, Delete to remove it.'),
            }}
            nodes={exporting ? nodes.map((n: any) => ({ ...n, selected: false })) : hits.length ? nodes.map((n: any) => hits.some((h) => h.id === n.id) ? { ...n, className: hitClass(current?.id === n.id) } : n) : nodes}
            edges={exporting ? edges.map((e: any) => ({ ...e, selected: false })) : hits.length ? edges.map((e: any) => hits.some((h) => h.id === e.id) ? { ...e, className: hitClass(current?.id === e.id) } : e) : edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
            onConnect={(c) => setEdges((all) => addEdge({ ...c, id: crypto.randomUUID() }, all))}
            connectionMode={ConnectionMode.Loose} colorMode={theme} defaultViewport={viewport.current}
            onMoveEnd={(event, v) => { viewport.current = v; if (event) onChange(snapshot) }}
            onBeforeDelete={async () => { history.current.push({ ...latest.current }); return true }}
            onEdgeDoubleClick={(e, edge) => setLabelling({ id: edge.id, x: e.clientX, y: e.clientY, text: String(edge.label ?? '') })}
            defaultEdgeOptions={{ markerEnd: { type: MarkerType.ArrowClosed } }}
            deleteKeyCode={['Backspace', 'Delete']} zoomOnDoubleClick={false} minZoom={0.2} maxZoom={2.5} proOptions={{ hideAttribution: true }}>
            <Background gap={24} size={1} />
            <Controls showInteractive={false} />
          </ReactFlow>
          {!nodes.length && <p className="board-hint">{t('Double-click anywhere to write a card. Drag from a card\'s edge to draw an arrow.')}</p>}
        </div>
        {labelling && <input className="edge-label" autoFocus dir="auto" style={{ left: labelling.x - 80, top: labelling.y - 16 }} value={labelling.text} placeholder={t('Label the arrow')}
          onChange={(e) => { const text = e.target.value; setLabelling({ ...labelling, text }); setEdges((all) => all.map((x) => x.id === labelling.id ? { ...x, label: text } : x)) }}
          onBlur={() => setLabelling(null)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); setLabelling(null) } }} />}
      </div>
    </Pages.Provider>
  )
}

export const Canvas = (props: Props) => <ReactFlowProvider><Desk {...props} /></ReactFlowProvider>
