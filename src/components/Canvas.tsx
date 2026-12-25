// A free board of cards and arrows for one project.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  Background, ConnectionMode, Controls, Handle, MarkerType, NodeResizer, NodeToolbar, Position, ReactFlow, ReactFlowProvider,
  addEdge, useEdgesState, useNodesState, useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Asset, BoardFull, DocMeta, assetUrl, store } from '../lib/api'
import { importImage, pickImages } from '../lib/images'
import { Popover } from './ui'

const Pages = createContext<{ docs: DocMeta[]; open: (id: string) => void }>({ docs: [], open: () => {} })
const TINTS = ['', 'red', 'amber', 'green', 'blue', 'violet']

function Card({ id, selected, data, className = '', children, onDoubleClick }: any) {
  const flow = useReactFlow()
  return (
    <div className={`card ${data.tint ? `tint-${data.tint}` : ''} ${className}`} onDoubleClick={onDoubleClick}>
      <NodeResizer isVisible={selected} minWidth={120} minHeight={60} />
      <NodeToolbar isVisible={selected} className="card-tools">
        {TINTS.map((t) => <button type="button" key={t} className={`dot tint-${t}`} title={t || 'No colour'} aria-label={t || 'No colour'}
          onClick={() => flow.updateNodeData(id, { tint: t })} />)}
        <button type="button" className="remove" onClick={() => flow.deleteElements({ nodes: [{ id }] })}>Delete</button>
      </NodeToolbar>
      {children}
      {([['t', Position.Top], ['r', Position.Right], ['b', Position.Bottom], ['l', Position.Left]] as const).map(([h, p]) => <Handle key={h} id={h} type="source" position={p} />)}
    </div>
  )
}

function TextCard(props: any) {
  const flow = useReactFlow()
  const [editing, setEditing] = useState(!props.data.text)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (editing) setTimeout(() => ref.current?.focus(), 30) }, [editing])
  return (
    <Card {...props} onDoubleClick={() => setEditing(true)}>
      {editing
        ? <textarea ref={ref} className="nodrag nowheel" dir="auto" value={props.data.text} placeholder="Write…"
            onChange={(e) => flow.updateNodeData(props.id, { text: e.target.value })} onBlur={() => setEditing(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(false) } }} />
        : <div className="card-text" dir="auto">{props.data.text || <em>Double-click to write</em>}</div>}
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
      <small>{doc ? doc.docType : 'Page removed'}</small>
      <strong dir="auto">{doc?.title ?? '—'}</strong>
      {doc && <small>{doc.wordCount.toLocaleString()} words · double-click to open</small>}
    </Card>
  )
}

const nodeTypes = { text: TextCard, image: ImageCard, page: PageCard }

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
    <Pages.Provider value={{ docs, open: onOpenPage }}>
      <div className="board">
        <div className="board-bar">
          <h2 dir="auto">{board.title}</h2>
          <span className="spacer" />
          <button type="button" className="text-action" onClick={() => add('text', { text: '' })}>+ Card</button>
          <span onMouseDown={() => { store.listReferences(board.projectId).then(setImages) }}>
            <Popover label="+ Image" title="Add an image" align="right">
              {(close) => <>
                <button type="button" onClick={async () => {
                  close()
                  for (const file of await pickImages()) {
                    try { addImage(await importImage(board.projectId, file, true)) }
                    catch (e) { onError(`Could not add ${file.name}: ${(e as Error).message}`) }
                  }
                }}>From a file…</button>
                {!!images.length && <><hr /><div className="pick">{images.map((a) =>
                  <button type="button" key={a.id} title={a.caption || a.name} onClick={() => { close(); addImage(a) }}><img src={assetUrl(a.id)} alt={a.name} /></button>)}</div></>}
              </>}
            </Popover>
          </span>
          <Popover label="+ Page" title="Add one of your pages" align="right">
            {(close) => <>
              {docs.filter((d) => d.kind === 'document').map((d) => <button type="button" dir="auto" key={d.id} onClick={() => { close(); add('page', { documentId: d.id }, undefined, 220, 100) }}>{d.title}</button>)}
              {!docs.some((d) => d.kind === 'document') && <p>No pages yet.</p>}
            </>}
          </Popover>
        </div>
        <div className="board-surface" ref={wrap}
          onDoubleClick={(e) => {
            if ((e.target as Element).classList.contains('react-flow__pane')) add('text', { text: '' }, flow.screenToFlowPosition({ x: e.clientX - 20, y: e.clientY - 20 }))
          }}>
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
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
          {!nodes.length && <p className="board-hint">Double-click anywhere to write a card. Drag from a card's edge to draw an arrow.</p>}
        </div>
        {labelling && <input className="edge-label" autoFocus dir="auto" style={{ left: labelling.x - 80, top: labelling.y - 16 }} value={labelling.text} placeholder="Label the arrow"
          onChange={(e) => { const text = e.target.value; setLabelling({ ...labelling, text }); setEdges((all) => all.map((x) => x.id === labelling.id ? { ...x, label: text } : x)) }}
          onBlur={() => setLabelling(null)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); setLabelling(null) } }} />}
      </div>
    </Pages.Provider>
  )
}

export const Canvas = (props: Props) => <ReactFlowProvider><Desk {...props} /></ReactFlowProvider>
