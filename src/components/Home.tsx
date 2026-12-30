import { useEffect, useState } from 'react'
import { HomeData, ShelfProject, Ui } from '../lib/api'
import { classification } from './ProjectDialog'
import { ProjectFolders } from './ProjectFolders'
import { GroupEdit, ProjectGroupDialog } from './ProjectGroupDialog'
import { Dialog, Confirm } from './Dialog'
import { Icon } from './icons'
import { Popover, RenameInput, Select } from './ui'
import { UpdateOffer } from './UpdatePopup'
import { RailFoot } from './RailFoot'
import { BookCover, CLOTHS, cloth } from './BookCover'
import { when } from '../lib/date'
import { count, locale, t } from '../lib/i18n'
import { fold } from '../lib/find.js'

export interface HomeActions {
  navigate(page: string): void
  changeView(view: Ui['shelfView']): void
  pinOrder: string[]
  reorderPins(ids: string[]): void
  pin(id: string, pinned: boolean): void
  move(id: string, group: string | null): void
  saveGroup(id: string | null, name: string, members: string[]): Promise<void>
  deleteGroup(id: string): void
  openDocument(projectId: string, documentId: string): void
  openProject(id: string): void
  editDetails(project: ShelfProject): void
  newProject(): void
  rename(id: string, title: string): void
  chooseCover(id: string): void
  removeCover(id: string): void
  coverStyle(id: string, style: string): void
  remove(id: string, title: string): void
}

export function Home({ page, view, data, actions, theme, sort, onSort, onTheme, onTrash, onFullScreen, onSearch, onSettings, full, offer }: { page: string; view: 'grid' | 'list'; data: HomeData; actions: HomeActions; theme: Ui['theme']; sort: Ui['shelfSort']; onSort: (s: Ui['shelfSort']) => void; onTheme: () => void; onTrash: () => void; onFullScreen: () => void; onSearch: () => void; onSettings: () => void; full: boolean; offer: UpdateOffer }) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const [type, setType] = useState('')
  const [genre, setGenre] = useState('')
  const [filter, setFilter] = useState('')
  const [edit, setEdit] = useState<GroupEdit | null>(null)
  const [moving, setMoving] = useState<ShelfProject | null>(null)
  const [deleting, setDeleting] = useState(false)
  const { resume, projects, recent, groups } = data
  const home = page === 'home'
  const group = groups.find(g => g.id === page)
  const groupNames = new Map(groups.map(g => [g.id, g.name]))
  const ranks = new Map(actions.pinOrder.map((id, i) => [id, i]))
  const pinned = projects.filter(p => p.pinned).sort((a, b) =>
    (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size))
  const [drag, setDrag] = useState<{ id: string; over: string } | null>(null)
  const from = pinned.findIndex(p => p.id === drag?.id)
  function movePin(source: number, target: number) {
    if (source < 0 || source === target || target < 0 || target >= pinned.length) return
    const order = pinned.map(p => p.id)
    const [id] = order.splice(source, 1)
    order.splice(target, 0, id)
    actions.reorderPins(order)
  }
  useEffect(() => {
    if (page === 'pins' && !pinned.length) actions.navigate('all')
  }, [page, pinned.length, actions.navigate])
  const needle = fold(filter.trim()).out
  const filtering = !home && Boolean(type || genre)
  const folderMode = page === 'all' && groups.length > 0 && !filtering
  const options = (values: string[], label: string): [string, string][] => [
    ['', label], ...[...new Set(values.filter(Boolean))].map((v): [string, string] => [v, classification(v)]),
  ]
  const bookTypes = options(projects.map(p => p.bookType), t('All types'))
  const genres = options(projects.flatMap(p => p.genres), t('All genres'))
  useEffect(() => {
    if (type && !projects.some(p => p.bookType === type)) setType('')
    if (genre && !projects.some(p => p.genres.includes(genre))) setGenre('')
  }, [projects, type, genre])
  const folders = folderMode ? groups.filter(g => !needle || fold(g.name).out.includes(needle)) : []
  const shown = home
    ? [...projects].sort((a, b) => (b.openedAt ?? '').localeCompare(a.openedAt ?? '')).slice(0, 5)
    : projects.filter(p => (!type || type === p.bookType) && (!genre || p.genres.includes(genre)) && (!needle || fold(p.title).out.includes(needle)) &&
        (group ? p.groupId === group.id : folderMode && !needle ? !p.groupId : page === 'pins' ? p.pinned : true))
  if (!home && sort === 'title') shown.sort((a, b) => a.title.localeCompare(b.title, ['ar', 'en']))
  function navigate(to: string) {
    setFilter('')
    setType('')
    setGenre('')
    actions.navigate(to)
  }
  const heading = page === 'pins' ? t('Pinned')
    : needle || filtering ? t('Matching projects')
    : groups.length ? t('Outside folders') : t('Projects')
  const now = new Date()

  // Right-click a book for the same options as its ⋯ button.
  const openMenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault()
    const button = event.currentTarget.querySelector<HTMLButtonElement>('.popover > button')
    if (button?.getAttribute('aria-expanded') === 'false') button.click()
  }

  function book(p: ShelfProject) {
    const categories = [p.bookType, ...p.genres].filter(Boolean).map(classification).join(' · ')
    return (
      <div className="book" key={p.id} onContextMenu={renaming === p.id ? undefined : openMenu}>
        <button type="button" className="cover" aria-label={t('Open {name}', { name: p.title })} onClick={() => actions.openProject(p.id)}>
          <BookCover project={p} />
        </button>
        {!!p.pinned && <span className="pin-badge" title={t('Pinned')}><Icon name="pin" /></span>}
        <div className="book-line">
          <div>
            {renaming === p.id
              ? <RenameInput value={p.title} onDone={(title) => { setRenaming(null); if (title) actions.rename(p.id, title) }} />
              : <button type="button" className="book-title" dir="auto" title={p.title} onClick={() => actions.openProject(p.id)}>{p.title}</button>}
            <div className="book-summary">
              {categories && <><bdi className="book-categories" title={categories}>{categories}</bdi><span>·</span></>}
              <span>{count(p.words, 'word')}</span>
            </div>
            <div className="book-meta">{t('Edited {when}', { when: when(p.updatedAt) })}</div>
          </div>
          {!home && !group && p.groupId && <button type="button" className="group-tag" dir="auto" onClick={() => navigate(p.groupId!)}>{groupNames.get(p.groupId)}</button>}
          <Popover label={<Icon name="more" />} title={t('Options for {name}', { name: p.title })} align="right">
            {(close) => {
              const item = (label: string, fn: () => void, className = '') => <button type="button" className={className} onClick={() => { close(); fn() }}>{label}</button>
              return <>
                {item(t('Project details'), () => actions.editDetails(p))}
                {item(p.pinned ? t('Unpin project') : t('Pin project'), () => actions.pin(p.id, !p.pinned))}
                {item(t('Move to folder'), () => groups.length ? setMoving(p) : setEdit({ project: p }))}
                <hr />
                {!p.coverId && <>
                  <p>{t('Cover colour')}</p>
                  <div className="swatches cloths">
                    {CLOTHS.map(([key, name, colour]) => <button type="button" key={key} title={t(name)} aria-label={t(name)} className={cloth(p)[0] === key ? 'on' : ''}
                      style={{ background: colour }} onClick={() => { close(); actions.coverStyle(p.id, key) }} />)}
                  </div>
                </>}
                {item(t(p.coverId ? 'Change cover picture' : 'Add cover picture'), () => actions.chooseCover(p.id))}
                {p.coverId && item(t('Remove cover picture'), () => actions.removeCover(p.id))}
                {item(t('Rename'), () => setRenaming(p.id))}
                <hr />
                {item(t('Delete project'), () => actions.remove(p.id, p.title), 'danger')}
              </>
            }}
          </Popover>
        </div>
      </div>
    )
  }

  const resumed = resume && projects.find((p) => p.id === resume.projectId)

  return (
    <div className="library">
      <nav className="rail" aria-label={t('Library')}>
        <div className="brand"><img className="mark" src="./mark.png" alt="" /><span className="wordmark">{t('Habka')}</span></div>
        <button type="button" className="nav" onClick={actions.newProject}><Icon name="plus" />{t('New project')}</button>
        <div className="rail-rule" />
        <button type="button" className={home ? 'nav on' : 'nav'} aria-current={home ? 'page' : undefined} onClick={() => navigate('home')}><Icon name="home" />{t('Home')}</button>
        <button type="button" className={!home && page !== 'pins' ? 'nav on' : 'nav'} aria-current={!home ? 'page' : undefined} onClick={() => navigate('all')}><Icon name="library" />{t('All projects')}</button>
        <button type="button" className="nav" onClick={onSearch}><Icon name="search" />{t('Search')}</button>
        <button type="button" className="nav" onClick={onTrash}><Icon name="trash" />{t('Trash')}</button>
        {!!pinned.length && <>
          <div className="rail-rule" />
          <button type="button" className={page === 'pins' ? 'nav on' : 'nav'} onClick={() => navigate('pins')}><Icon name="pin" />{t('Pinned')}</button>
          <div className="pin-list" onDragLeave={e => {
            if (drag && !e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag({ ...drag, over: '' })
          }}>
            {pinned.map((p, index) => <div className="pin-link" key={p.id}
              data-drop={drag?.over === p.id && from !== index ? (from < index ? 'after' : 'before') : undefined}
              onDragOver={e => {
                if (!drag) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                if (drag.over !== p.id) setDrag({ ...drag, over: p.id })
              }}
              onDrop={e => {
                if (!drag) return
                e.preventDefault()
                setDrag(null)
                movePin(from, index)
              }}>
              <button type="button" onClick={() => actions.openProject(p.id)} title={p.title}
                draggable={pinned.length > 1} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                onDragStart={e => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('application/x-habka-pin', p.id)
                  setDrag({ id: p.id, over: p.id })
                }}
                onDragEnd={() => setDrag(null)}
                onKeyDown={e => {
                  if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
                  e.preventDefault()
                  const button = e.currentTarget
                  movePin(index, index + (e.key === 'ArrowUp' ? -1 : 1))
                  requestAnimationFrame(() => { button.focus(); button.scrollIntoView({ block: 'nearest' }) })
                }}>
                <span style={{ background: cloth(p)[2] }} /><bdi>{p.title}</bdi>
              </button>
              <button type="button" title={t('Unpin project')} aria-label={t('Unpin project')} onClick={() => actions.pin(p.id, false)}>×</button>
            </div>)}
          </div>
        </>}
        <span className="spacer" />
        <div className="rail-rule" />
        <footer><RailFoot theme={theme} full={full} offer={offer} onSettings={onSettings} onTheme={onTheme} onFullScreen={onFullScreen} /></footer>
      </nav>
      {edit && <ProjectGroupDialog edit={edit} data={data} actions={actions} close={() => { setFilter(''); setEdit(null) }} />}
      {group && deleting && <Confirm onClose={() => setDeleting(false)} question={{
        title: t('Delete folder'), body: t('The projects will stay in your library outside folders.'),
        yes: t('Delete folder'), run: () => actions.deleteGroup(group.id)
      }} />}
      {moving && <Dialog title={t('Move to folder')} onClose={() => setMoving(null)}>
        <p dir="auto">{moving.title}</p>
        <div className="move-groups">
          {[{ id: '', name: t('Outside folders') }, ...groups].map(g => <button type="button" key={g.id}
            disabled={g.id === (moving.groupId ?? '')} onClick={() => { actions.move(moving.id, g.id || null); setMoving(null) }}>
            <bdi>{g.name}</bdi>{g.id === (moving.groupId ?? '') && ' ✓'}
          </button>)}
        </div>
        <button type="button" className="text-action" onClick={() => { setEdit({ project: moving }); setMoving(null) }}>{t('New folder')}</button>
      </Dialog>}

      <div className="home" key={page}>
        <div className="lib-inner">
          {home && <>
          <header className="greeting">
            <h1>{t(now.getHours() < 12 ? 'Good morning' : 'Good evening')}</h1>
            <span className="today">{now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          </header>

          {resume && (
            <section aria-label={t('Continue Writing')}>
              <h2>{t('Continue Writing')}</h2>
              <button type="button" className="resume" onClick={() => actions.openDocument(resume.projectId, resume.id)}>
                <span className="resume-cover">{resumed && <BookCover project={resumed} />}</span>
                <span className="resume-text">
                  <strong dir="auto">{resume.title}</strong>
                  <small><bdi>{resume.projectTitle}</bdi> · {count(resume.wordCount, 'word')} · {t('Edited {when}', { when: when(resume.updatedAt) })}</small>
                  {resumed && (resumed.bookType || resumed.genres.length > 0) && <span className="book-categories" dir="auto">
                    {[resumed.bookType, ...resumed.genres].filter(Boolean).map(classification).join(' · ')}
                  </span>}
                  {resume.excerpt && <span className="excerpt" dir="auto">{resume.excerpt}</span>}
                  <span className="go">{t('Continue writing →')}</span>
                </span>
              </button>
            </section>
          )}

          </>}
          <section aria-label={home ? t('Recent projects') : t('All projects')}>
            {home ? <div className="shelf-head">
              <h2>{t('Recent projects')}</h2>
              <button type="button" className="text-action all-projects" onClick={() => navigate('all')}>{t('All projects')} <Icon name="forward" /></button>
            </div> : <>
              <header className="greeting library-title">
                <h1>{t('All projects')}</h1>
                <input dir="auto" type="search" value={filter} placeholder={t('Filter projects')} aria-label={t('Filter projects')}
                  onChange={e => setFilter(e.target.value)} />
              </header>
              {page === 'all' && !filtering && (!needle || folders.length > 0) && (
                <ProjectFolders groups={folders} projects={projects} open={navigate} create={() => setEdit({})} />
              )}
              <div className="shelf-head">
                {group ? (
                  <div className="group-header">
                    <button type="button" className="tool folder-back-link" title={t('Back to all projects')} aria-label={t('Back to all projects')} onClick={() => navigate('all')}><Icon name="back" /></button>
                    <h2><bdi>{group.name}</bdi></h2>
                    <button type="button" className="text-action" onClick={() => setEdit({ group })}>{t('Edit folder')}</button>
                    <button type="button" className="tool" title={t('Delete folder')} aria-label={t('Delete folder')} onClick={() => setDeleting(true)}><Icon name="trash" /></button>
                  </div>
                ) : <h2>{heading}</h2>}
                <div className="shelf-views">
                  {(['grid', 'list'] as const).map(mode => <button type="button" key={mode} className="tool" aria-pressed={view === mode}
                    title={mode === 'grid' ? t('Grid view') : t('List view')} aria-label={mode === 'grid' ? t('Grid view') : t('List view')}
                    onClick={() => actions.changeView(mode)}><Icon name={mode} /></button>)}
                </div>
              </div>
              <div className="category-filters">
                {(bookTypes.length > 1 || type) && <Select title={t('Book type')} value={type} options={bookTypes} onChange={setType} />}
                {(genres.length > 1 || genre) && <Select title={t('Genre')} value={genre} options={genres} onChange={setGenre} />}
                {filtering && <button type="button" className="text-action quiet" onClick={() => { setType(''); setGenre('') }}>{t('Clear filters')}</button>}
                <div className="sort-control">
                  <Select title={t('Sort')} value={sort} align="right" options={[['edited', t('Last edited')], ['title', t('Title')]]} onChange={v => onSort(v as Ui['shelfSort'])} />
                </div>
              </div>
            </>}
            {!projects.length ? <p className="hint">{t('The shelf is empty.')} <button type="button" className="text-action" onClick={actions.newProject}>{t('Start a project')}</button></p>
              : shown.length ? (
                <div className={home ? 'shelf latest' : view === 'grid' ? 'shelf' : 'shelf shelf-list'}>
                  {shown.map(book)}
                </div>
              ) : folders.length ? null : <p className="hint">{group && !needle && !filtering ? t('No projects in this folder.') : t('No project matches.')}</p>}
          </section>

          {home && !!recent.length && (
            <details className="older-pages">
              <summary>{t('Recent Documents')}</summary>
              <ul className="recent">
                {recent.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => actions.openDocument(d.projectId, d.id)}>
                      <span dir="auto">{d.title}</span><span dir="auto">{d.projectTitle}</span><time dateTime={d.updatedAt}>{when(d.updatedAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}
