import { useEffect, useMemo, useState } from 'react'
import {
  Background, BaseEdge, Controls, Edge, EdgeLabelRenderer, EdgeProps, Handle, Node, NodeProps, Position,
  ReactFlow, ReactFlowProvider, useInternalNode, useNodesState, useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Cast, Character, Relationship, Ui } from '../lib/api'
import { t } from '../lib/i18n'
import { CastActions, Face, RelationshipDialog, matches, nameOf } from './Characters'
import { Icon } from './icons'

type PersonNode = Node<{ character: Character; found: boolean }, 'person'>
type TieEdge = Edge<{ link: Relationship; bend: number }, 'tie'>
const SIZE = 64

// People who have never been dragged stand around a circle, in list order.
function place(c: Character, i: number, n: number) {
  if (c.x !== null && c.y !== null) return { x: c.x, y: c.y }
  const radius = Math.max(170, n * 34), angle = (i / n) * Math.PI * 2 - Math.PI / 2
  return { x: Math.round(radius * 1.35 * Math.cos(angle)), y: Math.round(radius * Math.sin(angle)) }
}

function Person({ data }: NodeProps<PersonNode>) {
  return (
    <div className={`map-person ${data.found ? 'found' : ''}`}>
      <Face character={data.character} />
      <Handle type="source" position={Position.Top} isConnectable={false} />
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <strong dir="auto">{nameOf(data.character)}</strong>
    </div>
  )
}

// A line between the two faces. Several lines between the same pair bow apart.
function Tie({ source, target, data, selected, markerEnd }: EdgeProps<TieEdge>) {
  const a = useInternalNode(source), b = useInternalNode(target)
  if (!a || !b) return null
  const centre = (node: typeof a) => ({ x: node.internals.positionAbsolute.x + (node.measured.width ?? SIZE) / 2, y: node.internals.positionAbsolute.y + SIZE / 2 })
  const from = centre(a), to = centre(b)
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length]
  // The side of the bow must not depend on which way the line was drawn.
  const side = source < target ? 1 : -1
  const bend = (data?.bend ?? 0) * side
  const control = { x: (from.x + to.x) / 2 - uy * bend * 2, y: (from.y + to.y) / 2 + ux * bend * 2 }
  const gap = SIZE / 2 + 6
  const trim = (point: { x: number; y: number }) => {
    const d = Math.hypot(control.x - point.x, control.y - point.y) || 1
    return { x: point.x + ((control.x - point.x) / d) * gap, y: point.y + ((control.y - point.y) / d) * gap }
  }
  const start = trim(from), end = trim(to)
  const path = `M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`
  const label = { x: (start.x + 2 * control.x + end.x) / 4, y: (start.y + 2 * control.y + end.y) / 4 }
  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd} interactionWidth={22} style={data?.link.type === 'Unknown' ? { strokeDasharray: '6 5' } : undefined} />
      <EdgeLabelRenderer>
        <span className={`map-label ${selected ? 'on' : ''}`} dir="auto" style={{ transform: `translate(-50%,-50%) translate(${label.x}px,${label.y}px)` }}>{t(data!.link.type)}</span>
      </EdgeLabelRenderer>
    </>
  )
}

const nodeTypes = { person: Person }
const edgeTypes = { tie: Tie }

function Surface({ cast, theme, actions }: { cast: Cast; theme: Ui['theme']; actions: CastActions }) {
  const flow = useReactFlow()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Relationship | 'new' | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState<PersonNode>([])

  useEffect(() => {
    setNodes((old) => cast.characters.map((c, i) => ({
      ...old.find((n) => n.id === c.id), id: c.id, type: 'person' as const,
      position: old.find((n) => n.id === c.id)?.position ?? place(c, i, cast.characters.length),
      data: { character: c, found: c.id === found },
    })))
  }, [cast.characters, found])

  const edges = useMemo((): TieEdge[] => {
    const seen = new Map<string, number>()
    const pair = (r: Relationship) => [r.fromId, r.toId].sort().join()
    const total = new Map<string, number>()
    for (const r of cast.relationships) total.set(pair(r), (total.get(pair(r)) ?? 0) + 1)
    return cast.relationships.map((r) => {
      const i = seen.get(pair(r)) ?? 0
      seen.set(pair(r), i + 1)
      return {
        id: r.id, type: 'tie', source: r.fromId, target: r.toId, selected: r.id === chosen,
        markerEnd: r.directed ? 'map-arrow' : undefined, data: { link: r, bend: (i - (total.get(pair(r))! - 1) / 2) * 34 },
      }
    })
  }, [cast.relationships, chosen])

  const link = cast.relationships.find((r) => r.id === chosen)
  const person = (id: string) => cast.characters.find((c) => c.id === id)
  const results = query.trim() ? cast.characters.filter((c) => matches(c, query)).slice(0, 8) : []
  function show(id: string) {
    const node = nodes.find((n) => n.id === id)
    setFound(id)
    setQuery('')
    if (node) flow.setCenter(node.position.x + SIZE / 2, node.position.y + SIZE / 2, { zoom: 1.2, duration: 400 })
  }

  return (
    <div className="map">
      <svg className="map-defs" aria-hidden><defs>
        <marker id="map-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" /></marker>
      </defs></svg>
      <div className="map-bar">
        <button type="button" className="text-action quiet" onClick={actions.list}>{t('All characters')}</button>
        <div className="map-find">
          <input type="search" dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Find in the map')} aria-label={t('Find in the map')}
            onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) show(results[0].id) }} />
          {results.length > 0 && <div className="menu left">{results.map((c) => <button type="button" dir="auto" key={c.id} onClick={() => show(c.id)}>{nameOf(c)}</button>)}</div>}
        </div>
        <span className="spacer" />
        <button type="button" className="solid" disabled={cast.characters.length < 2} onClick={() => setDialog('new')}><Icon name="plus" />{t('New relationship')}</button>
      </div>
      <div className="map-surface">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange} colorMode={theme}
          onNodeClick={(_, node) => actions.open(node.id)}
          onNodeDragStop={(_, node) => actions.change(node.id, { x: Math.round(node.position.x), y: Math.round(node.position.y) })}
          onEdgeClick={(_, edge) => setChosen(edge.id)} onPaneClick={() => { setChosen(null); setFound(null) }}
          nodeDragThreshold={4} nodesConnectable={false} deleteKeyCode={null} fitView fitViewOptions={{ padding: 0.3, maxZoom: 1 }} minZoom={0.2} maxZoom={2.5} proOptions={{ hideAttribution: true }}
          ariaLabelConfig={{
            'controls.ariaLabel': t('Zoom controls'), 'controls.zoomIn.ariaLabel': t('Zoom in'), 'controls.zoomOut.ariaLabel': t('Zoom out'), 'controls.fitView.ariaLabel': t('Show everything'),
            'node.a11yDescription.default': t('Press Enter to open, arrows to move.'), 'edge.a11yDescription.default': t('Press Enter to see the relationship.'),
          }}>
          <Background gap={24} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
        {!cast.characters.length && <p className="board-hint">{t('No one here yet. Add a character when your story needs one.')}</p>}
        {link && <div className="map-card">
          <h3 dir="auto">{nameOf(person(link.fromId))} <span>{link.directed ? (document.documentElement.dir === 'rtl' ? '←' : '→') : '—'}</span> {nameOf(person(link.toId))}</h3>
          <p className="kind">{t(link.type)}</p>
          {link.description && <p dir="auto">{link.description}</p>}
          <div>
            <button type="button" className="text-action" onClick={() => setDialog(link)}>{t('Edit')}</button>
            <button type="button" className="text-action quiet" onClick={() => { setChosen(null); actions.unlink(link) }}>{t('Delete')}</button>
          </div>
        </div>}
      </div>
      {dialog && <RelationshipDialog cast={cast} link={dialog === 'new' ? null : dialog} actions={actions} onClose={() => setDialog(null)} />}
    </div>
  )
}

export const RelationMap = (props: { cast: Cast; theme: Ui['theme']; actions: CastActions }) =>
  <ReactFlowProvider><Surface {...props} /></ReactFlowProvider>
