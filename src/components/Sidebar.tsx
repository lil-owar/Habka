import { useRef, useState } from 'react'
import { Area, Board, DocMeta, Project } from '../lib/api'
import { Icon } from './icons'
import { Popover, RenameInput } from './ui'
import { when } from '../lib/date'

const AREAS: { area: Area; label: string }[] = [
  { area: 'manuscript', label: 'Manuscript' },
  { area: 'notes', label: 'Project notes' },
  { area: 'research', label: 'Research' },
]

export interface Actions {
  goHome(): void
  goTrash(): void
  goSearch(): void
  openBoard(id: string): void
  newBoard(): void
  renameBoard(id: string, title: string): void
  removeBoard(id: string): void
  place(id: string, targetId: string | null): void
  openProject(id: string): void
  newProject(): void
  renameProject(title: string): void
  deleteProject(): void
  restoreProject(id: string): void
  open(id: string): void
  create(area: Area, kind: 'document' | 'section', parentId?: string | null): void
  rename(id: string, title: string): void
  importWord(area: Area): void
  move(id: string, direction: -1 | 1): void
  setParent(id: string, parentId: string | null): void
  duplicate(id: string): void
  remove(id: string): void
  restore(ids: string[]): void
}

export function Sidebar({ projects, project, docs, currentId, renaming, setRenaming, actions, width, onResize, boards, boardId }: {
  boards: Board[]; boardId: string | null
  width: number; onResize: (w: number) => void
  projects: Project[]; project: Project; docs: DocMeta[]; currentId: string | null
  renaming: string | null; setRenaming: (id: string | null) => void; actions: Actions
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const dragged = useRef<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [live, setLive] = useState<number | null>(null)
  const size = (w: number) => Math.min(440, Math.max(200, Math.round(w)))
  const drop = (key: string, targetId: string | null, area: Area) => ({
    onDragOver: (e: React.DragEvent) => {
      if (docs.find((d) => d.id === dragged.current)?.area !== area) return
      e.preventDefault()
      setOver(key)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      if (dragged.current) actions.place(dragged.current, targetId)
      setOver(null)
    },
  })

  function resize(event: React.PointerEvent) {
    event.preventDefault()
    let next = width
    const move = (e: PointerEvent) => { next = size(e.clientX); setLive(next) }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      onResize(next)
      setLive(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  function row(doc: DocMeta, number: number | null) {
    const section = doc.kind === 'section'
    const sections = docs.filter((d) => d.kind === 'section' && d.area === doc.area && d.id !== doc.parentId)
    return (
      <div key={doc.id} className={`row ${section ? 'section' : ''} ${doc.id === currentId ? 'active' : ''} ${doc.parentId ? 'child' : ''} ${over === doc.id ? 'over' : ''}`}
        draggable={renaming !== doc.id} onDragStart={(e) => { dragged.current = doc.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '') }}
        onDragEnd={() => { dragged.current = null; setOver(null) }} {...drop(doc.id, doc.id, doc.area)}>
        <span className="num">{section ? (
          <button type="button" className={`twist ${collapsed.has(doc.id) ? 'closed' : ''}`} aria-label="Collapse section"
            onClick={() => setCollapsed((c) => { const n = new Set(c); n.has(doc.id) ? n.delete(doc.id) : n.add(doc.id); return n })}><Icon name="chevron" /></button>
        ) : number}</span>
        {renaming === doc.id ? (
          <RenameInput value={doc.title} onDone={(t) => { setRenaming(null); if (t) actions.rename(doc.id, t) }} />
        ) : (
          <button type="button" className="name" dir="auto" title={doc.title} onDoubleClick={() => setRenaming(doc.id)}
            onClick={() => !section && actions.open(doc.id)}>
            <span className="label">{doc.title}</span>
            {!section && <span className="meta" dir="ltr">{doc.wordCount.toLocaleString()} {doc.wordCount === 1 ? 'word' : 'words'} · <time dateTime={doc.updatedAt}>{when(doc.updatedAt)}</time></span>}
          </button>
        )}
        <Popover label={<Icon name="more" />} title={`Options for ${doc.title}`} className="row-menu" align="right">
          {(close) => {
            const item = (label: string, fn: () => void) => <button type="button" key={label} onClick={() => { close(); fn() }}>{label}</button>
            return <>
              {item('Rename', () => setRenaming(doc.id))}
              {section && item('Add chapter here', () => actions.create(doc.area, 'document', doc.id))}
              {item('Move up', () => actions.move(doc.id, -1))}
              {item('Move down', () => actions.move(doc.id, 1))}
              {!section && item('Duplicate as new draft', () => actions.duplicate(doc.id))}
              {!section && sections.map((s) => item(`Move into “${s.title}”`, () => actions.setParent(doc.id, s.id)))}
              {doc.parentId && item('Move out of section', () => actions.setParent(doc.id, null))}
              <hr />
              {item('Delete', () => actions.remove(doc.id))}
            </>
          }}
        </Popover>
      </div>
    )
  }

  return (
    <nav className="sidebar" aria-label="Projects and documents" style={{ width: live ?? width }}>
      <div className="resizer" title="Drag to resize. Double-click to reset." onPointerDown={resize} onDoubleClick={() => onResize(262)} />
      <header>
        <button type="button" className="home-link" onClick={actions.goHome}><Icon name="library" />Library</button>
        {renaming === project.id ? (
          <RenameInput value={project.title} onDone={(t) => { setRenaming(null); if (t) actions.renameProject(t) }} />
        ) : (
          <Popover className="project-switch" title="Switch project" label={<><span dir="auto">{project.title}</span><Icon name="chevron" /></>}>
            {(close) => <>
              {projects.map((p) => <button type="button" dir="auto" key={p.id} className={p.id === project.id ? 'on' : ''} onClick={() => { close(); actions.openProject(p.id) }}>{p.title}</button>)}
              <hr />
              <button type="button" onClick={() => { close(); actions.newProject() }}>New project</button>
              <button type="button" onClick={() => { close(); setRenaming(project.id) }}>Rename project</button>
              <button type="button" onClick={() => { close(); actions.deleteProject() }}>Delete project</button>
            </>}
          </Popover>
        )}
        <p className="project-meta">{((n) => `${n} ${n === 1 ? 'page' : 'pages'}`)(docs.filter((d) => d.kind === 'document').length)} · {docs.filter((d) => d.area === 'manuscript').reduce((n, d) => n + d.wordCount, 0).toLocaleString()} words</p>
      </header>

      <div className="tree">
        {AREAS.map(({ area, label }) => {
          let n = 0
          const top = docs.filter((d) => d.area === area && !d.parentId)
          return (
            <section key={area}>
              <div className={`heading ${over === area ? 'over' : ''}`} {...drop(area, null, area)}>
                <h2>{label}</h2>
                <Popover label={<Icon name="plus" />} title={`Add to ${label}`} align="right">
                  {(close) => <>
                    <button type="button" onClick={() => { close(); actions.create(area, 'document') }}>New {area === 'manuscript' ? 'chapter' : area === 'notes' ? 'note' : 'research page'}</button>
                    <button type="button" onClick={() => { close(); actions.create(area, 'section') }}>New section</button>
                    <button type="button" onClick={() => { close(); actions.importWord(area) }}>Import from Word…</button>
                  </>}
                </Popover>
              </div>
              {top.map((d) => d.kind === 'section'
                ? <div key={d.id}>{row(d, null)}{!collapsed.has(d.id) && docs.filter((c) => c.parentId === d.id).map((c) => row(c, area === 'manuscript' ? ++n : null))}</div>
                : row(d, area === 'manuscript' ? ++n : null))}
              {!top.length && <button type="button" className="empty" onClick={() => actions.create(area, 'document')}>Add the first page</button>}
            </section>
          )
        })}
        <section>
          <div className="heading">
            <h2>Canvas</h2>
            <button type="button" className="tool" title="New canvas" aria-label="New canvas" onClick={actions.newBoard}><Icon name="plus" /></button>
          </div>
          {boards.map((b) => (
            <div key={b.id} className={`row ${b.id === boardId ? 'active' : ''}`}>
              <span className="num">◇</span>
              {renaming === b.id
                ? <RenameInput value={b.title} onDone={(t) => { setRenaming(null); if (t) actions.renameBoard(b.id, t) }} />
                : <button type="button" className="name" dir="auto" onClick={() => actions.openBoard(b.id)} onDoubleClick={() => setRenaming(b.id)}><span className="label">{b.title}</span></button>}
              <Popover label={<Icon name="more" />} title={`Options for ${b.title}`} className="row-menu" align="right">
                {(close) => <>
                  <button type="button" onClick={() => { close(); setRenaming(b.id) }}>Rename</button>
                  <button type="button" onClick={() => { close(); actions.removeBoard(b.id) }}>Delete</button>
                </>}
              </Popover>
            </div>
          ))}
          {!boards.length && <button type="button" className="empty" onClick={actions.newBoard}>Plan on a canvas</button>}
        </section>
      </div>

      <footer>
        <button type="button" className="tool" title="Search every project (Ctrl/⌘ K)" onClick={actions.goSearch}><Icon name="search" />Search</button>
        <button type="button" className="tool" onClick={actions.goTrash}><Icon name="trash" />Trash</button>
      </footer>
    </nav>
  )
}
