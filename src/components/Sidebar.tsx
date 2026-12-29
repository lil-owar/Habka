import { Fragment, useRef, useState } from 'react'
import { Area, Board, Character, DocMeta, Project, Section, Ui } from '../lib/api'
import { UpdateOffer } from './UpdatePopup'
import { Icon } from './icons'
import { Popover, RenameInput } from './ui'
import { when } from '../lib/date'
import { count, t } from '../lib/i18n'
import { RailFoot } from './RailFoot'

const AREAS: { area: Area; label: string }[] = [
  { area: 'manuscript', label: 'Chapters' },
  { area: 'notes', label: 'Project notes' },
  { area: 'research', label: 'Research' },
]

// What can be added to a project besides its manuscript, in menu order.
const SECTIONS: [Section, string][] = [['characters', 'Characters'], ['notes', 'Project notes'], ['research', 'Research'], ['canvas', 'Canvas']]

export interface Actions {
  openDrafts(): void
  toggleSection(section: Section): void
  setPeek(on: boolean): void
  openCast(): void
  openMap(): void
  newCharacter(): void
  openCharacter(id: string): void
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

export function Sidebar({ projects, project, docs, currentId, renaming, setRenaming, actions, width, onResize, boards, boardId, hidden, foot, characters, people }: {
  characters: Character[]; people: { view: 'list' | 'profile' | 'map'; id?: string } | null
  hidden: boolean
  foot: { theme: Ui['theme']; full: boolean; offer: UpdateOffer; onSettings: () => void; onTheme: () => void; onFullScreen: () => void }
  boards: Board[]; boardId: string | null
  width: number; onResize: (w: number) => void
  projects: Project[]; project: Project; docs: DocMeta[]; currentId: string | null
  renaming: string | null; setRenaming: (id: string | null) => void; actions: Actions
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const dragged = useRef<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [live, setLive] = useState<number | null>(null)
  const shows = (key: Section) => Boolean(project.sections?.includes(key))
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
    const move = (e: PointerEvent) => { next = size(document.documentElement.dir === 'rtl' ? window.innerWidth - e.clientX : e.clientX); setLive(next) }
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
          <button type="button" className={`twist ${collapsed.has(doc.id) ? 'closed' : ''}`} aria-label={t('Collapse section')}
            onClick={() => setCollapsed((c) => { const n = new Set(c); n.has(doc.id) ? n.delete(doc.id) : n.add(doc.id); return n })}><Icon name="chevron" /></button>
        ) : number}</span>
        {renaming === doc.id ? (
          <RenameInput value={doc.title} onDone={(t) => { setRenaming(null); if (t) actions.rename(doc.id, t) }} />
        ) : (
          <button type="button" className="name" dir="auto" title={doc.title} onDoubleClick={() => setRenaming(doc.id)}
            onClick={() => !section && actions.open(doc.id)}>
            <span className="label">{doc.title}</span>
            {!section && <span className="meta" title={when(doc.updatedAt)}>
              <span className="doc-type">{t(doc.docType)}</span>
              <span className={doc.status === 'Final' ? 'finished' : ''}>{t(doc.status)}</span>
              <span className="word-total">{count(doc.wordCount, 'word')}</span>
            </span>}
          </button>
        )}
        <Popover label={<Icon name="more" />} title={t('Options for {name}', { name: doc.title })} className="row-menu" align="right">
          {(close) => {
            const item = (label: string, fn: () => void) => <button type="button" key={label} onClick={() => { close(); fn() }}>{label}</button>
            return <>
              {item(t('Rename'), () => setRenaming(doc.id))}
              {section && item(t('Add chapter here'), () => actions.create(doc.area, 'document', doc.id))}
              {item(t('Move up'), () => actions.move(doc.id, -1))}
              {item(t('Move down'), () => actions.move(doc.id, 1))}
              {!section && item(t('Duplicate as new draft'), () => actions.duplicate(doc.id))}
              {!section && sections.map((s) => item(t('Move into “{name}”', { name: s.title }), () => actions.setParent(doc.id, s.id)))}
              {doc.parentId && item(t('Move out of section'), () => actions.setParent(doc.id, null))}
              <hr />
              {item(t('Delete'), () => actions.remove(doc.id))}
            </>
          }}
        </Popover>
      </div>
    )
  }

  return (
    <nav className={`sidebar ${hidden ? 'closed' : ''} ${live ? 'resizing' : ''}`} inert={hidden} aria-label={t('Projects and documents')} style={{ width: live ?? width, '--w': `${live ?? width}px` } as React.CSSProperties}>
      <div className="resizer" title={t('Drag to resize. Double-click to reset.')} onPointerDown={resize} onDoubleClick={() => onResize(262)} />
      <header>
        <div className="side-top">
          <button type="button" className="nav home-link" onClick={actions.goHome}><Icon name="library" />{t('Library')}</button>
          <button type="button" className="tool" title={t('Search every project (Ctrl/⌘ K)')} aria-label={t('Search')} onClick={actions.goSearch}><Icon name="search" /></button>
          <Popover className="sections-menu" label={<Icon name="plus" />} title={t('Add or remove sections')} align="right">
            {() => <>
              <p>{t('Sections of this project')}</p>
              {SECTIONS.map(([key, label]) => <label key={key}><input type="checkbox" checked={shows(key)} onChange={() => actions.toggleSection(key)} />{t(label)}</label>)}
              {shows('characters') && <>
                <hr />
                <label><input type="checkbox" checked={Boolean(project.characterPeek)} onChange={(e) => actions.setPeek(e.target.checked)} />{t('Characters beside the page while writing')}</label>
              </>}
            </>}
          </Popover>
        </div>
        {renaming === project.id ? (
          <RenameInput value={project.title} onDone={(t) => { setRenaming(null); if (t) actions.renameProject(t) }} />
        ) : (
          <Popover className="project-switch" title={t('Switch project')} label={<><span dir="auto">{project.title}</span><Icon name="chevron" /></>}>
            {(close) => <>
              {projects.map((p) => <button type="button" dir="auto" key={p.id} className={p.id === project.id ? 'on' : ''} onClick={() => { close(); actions.openProject(p.id) }}>{p.title}</button>)}
              <hr />
              <button type="button" onClick={() => { close(); actions.newProject() }}>{t('New project')}</button>
              <button type="button" onClick={() => { close(); setRenaming(project.id) }}>{t('Rename project')}</button>
              <button type="button" onClick={() => { close(); actions.deleteProject() }}>{t('Delete project')}</button>
            </>}
          </Popover>
        )}
        <p className="project-meta">{count(docs.filter((d) => d.kind === 'document').length, 'page')} · {count(docs.filter((d) => d.area === 'manuscript').reduce((n, d) => n + d.wordCount, 0), 'word')}</p>
      </header>

      <div className="tree">
        {AREAS.filter(({ area }) => area === 'manuscript' || shows(area)).map(({ area, label }) => {
          let n = 0
          const top = docs.filter((d) => d.area === area && !d.parentId)
          return (
            <Fragment key={area}>
              <section>
                <div className={`heading ${over === area ? 'over' : ''}`} {...drop(area, null, area)}>
                  <h2>{t(label)}</h2>
                  <Popover label={<Icon name="plus" />} title={t('Add to {name}', { name: t(label) })} align="right">
                    {(close) => <>
                      <button type="button" onClick={() => { close(); actions.create(area, 'document') }}>{t(area === 'manuscript' ? 'New chapter' : area === 'notes' ? 'New note' : 'New research page')}</button>
                      <button type="button" onClick={() => { close(); actions.create(area, 'section') }}>{t('New section')}</button>
                      <button type="button" onClick={() => { close(); actions.importWord(area) }}>{t('Import from Word…')}</button>
                    </>}
                  </Popover>
                </div>
                {top.map((d) => d.kind === 'section'
                  ? <div key={d.id}>{row(d, null)}{!collapsed.has(d.id) && docs.filter((c) => c.parentId === d.id).map((c) => row(c, area === 'manuscript' ? ++n : null))}</div>
                  : row(d, area === 'manuscript' ? ++n : null))}
                {!top.length && <button type="button" className="empty" onClick={() => actions.create(area, 'document')}>{t('Add the first page')}</button>}
              </section>
              {area === 'manuscript' && shows('characters') && <section>
                <div className="heading">
                  <h2>{t('Characters')}</h2>
                  <button type="button" className="tool" title={t('New character')} aria-label={t('New character')} onClick={actions.newCharacter}><Icon name="plus" /></button>
                </div>
                <div className={`row plain ${people?.view === 'list' ? 'active' : ''}`}><span className="num">{characters.length || ''}</span><button type="button" className="name" onClick={actions.openCast}><span className="label">{t('All characters')}</span></button></div>
                <div className={`row plain ${people?.view === 'map' ? 'active' : ''}`}><span className="num">◇</span><button type="button" className="name" onClick={actions.openMap}><span className="label">{t('Relationship map')}</span></button></div>
                {characters.filter((c) => c.id === people?.id).map((c) => <div key={c.id} className="row plain child active"><span className="num" /><button type="button" className="name" dir="auto" onClick={() => actions.openCharacter(c.id)}><span className="label">{c.name || t('Unnamed')}</span></button></div>)}
              </section>}
            </Fragment>
          )
        })}
        {shows('canvas') && <section>
          <div className="heading">
            <h2>{t('Canvas')}</h2>
            <button type="button" className="tool" title={t('New canvas')} aria-label={t('New canvas')} onClick={actions.newBoard}><Icon name="plus" /></button>
          </div>
          {boards.map((b) => (
            <div key={b.id} className={`row ${b.id === boardId ? 'active' : ''}`}>
              <span className="num">◇</span>
              {renaming === b.id
                ? <RenameInput value={b.title} onDone={(t) => { setRenaming(null); if (t) actions.renameBoard(b.id, t) }} />
                : <button type="button" className="name" dir="auto" onClick={() => actions.openBoard(b.id)} onDoubleClick={() => setRenaming(b.id)}><span className="label">{b.title}</span></button>}
              <Popover label={<Icon name="more" />} title={t('Options for {name}', { name: b.title })} className="row-menu" align="right">
                {(close) => <>
                  <button type="button" onClick={() => { close(); setRenaming(b.id) }}>{t('Rename')}</button>
                  <button type="button" onClick={() => { close(); actions.removeBoard(b.id) }}>{t('Delete')}</button>
                </>}
              </Popover>
            </div>
          ))}
          {!boards.length && <button type="button" className="empty" onClick={actions.newBoard}>{t('Plan on a canvas')}</button>}
        </section>}
      </div>

      <button type="button" className="nav draft-open" onClick={actions.openDrafts}><Icon name="note" />{t('Draft')}</button>
      <footer>
        <button type="button" className="nav" title={t('Trash')} onClick={actions.goTrash}><Icon name="trash" />{t('Trash')}</button>
        <RailFoot {...foot} />
      </footer>
    </nav>
  )
}
