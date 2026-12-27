import { useState } from 'react'
import { HomeData, ShelfProject, Ui } from '../lib/api'
import { Icon } from './icons'
import { Popover, RenameInput, Select } from './ui'
import { UpdateOffer } from './UpdatePopup'
import { RailFoot } from './RailFoot'
import { BookCover, CLOTHS, cloth } from './BookCover'
import { when } from '../lib/date'
import { count, locale, t } from '../lib/i18n'
import { fold } from '../lib/find.js'

export interface HomeActions {
  openDocument(projectId: string, documentId: string): void
  openProject(id: string): void
  newProject(): void
  newDocument(projectId: string): void
  rename(id: string, title: string): void
  chooseCover(id: string): void
  removeCover(id: string): void
  coverStyle(id: string, style: string): void
  remove(id: string, title: string): void
}

export function Home({ data, actions, theme, sort, onSort, onTheme, onTrash, onFullScreen, onSearch, onSettings, full, offer }: { data: HomeData; actions: HomeActions; theme: Ui['theme']; sort: Ui['shelfSort']; onSort: (s: Ui['shelfSort']) => void; onTheme: () => void; onTrash: () => void; onFullScreen: () => void; onSearch: () => void; onSettings: () => void; full: boolean; offer: UpdateOffer }) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const { resume, projects, recent } = data
  const needle = fold(filter.trim()).out
  const shown = projects.filter((p) => !needle || fold(p.title).out.includes(needle))
  if (sort === 'title') shown.sort((a, b) => a.title.localeCompare(b.title, ['ar', 'en']))
  const now = new Date()

  // Right-click a book for the same options as its ⋯ button.
  const openMenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault()
    const button = event.currentTarget.querySelector<HTMLButtonElement>('.popover > button')
    if (button?.getAttribute('aria-expanded') === 'false') button.click()
  }

  function book(p: ShelfProject) {
    return (
      <div className="book" key={p.id} onContextMenu={renaming === p.id ? undefined : openMenu}>
        <button type="button" className="cover" aria-label={t('Open {name}', { name: p.title })} onClick={() => actions.openProject(p.id)}>
          <BookCover project={p} />
        </button>
        <div className="book-line">
          <div>
            {renaming === p.id
              ? <RenameInput value={p.title} onDone={(title) => { setRenaming(null); if (title) actions.rename(p.id, title) }} />
              : <div className="book-title" dir="auto" title={p.title}>{p.title}</div>}
            <div className="book-meta">{count(p.pages, 'page')} · {count(p.words, 'word')}</div>
            <div className="book-meta">{t('Edited {when}', { when: when(p.updatedAt) })}</div>
          </div>
          <Popover label={<Icon name="more" />} title={t('Options for {name}', { name: p.title })} align="right">
            {(close) => {
              const item = (label: string, fn: () => void, className = '') => <button type="button" className={className} onClick={() => { close(); fn() }}>{label}</button>
              return <>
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
        <div className="brand"><img className="mark" src="./mark.png" alt="" /><span className="wordmark">{t('Nibras')}</span></div>
        <button type="button" className="nav strong" onClick={actions.newProject}><Icon name="plus" />{t('New project')}</button>
        {!!projects.length && (
          <Popover className="nav-popover" label={<><Icon name="page" />{t('New page')}</>} title={t('New document')}>
            {(close) => <>
              <p>{t('In which project?')}</p>
              {projects.map((p) => <button type="button" dir="auto" key={p.id} onClick={() => { close(); actions.newDocument(p.id) }}>{p.title}</button>)}
            </>}
          </Popover>
        )}
        <div className="rail-rule" />
        <span className="nav on" aria-current="page"><Icon name="library" />{t('Library')}</span>
        <button type="button" className="nav" onClick={onSearch}><Icon name="search" />{t('Search')}</button>
        <button type="button" className="nav" onClick={onTrash}><Icon name="trash" />{t('Trash')}</button>
        <span className="spacer" />
        <div className="rail-rule" />
        <RailFoot theme={theme} full={full} offer={offer} onSettings={onSettings} onTheme={onTheme} onFullScreen={onFullScreen} />
      </nav>

      <div className="home">
        <div className="lib-inner">
          <header className="greeting">
            <h1>{t(now.getHours() < 12 ? 'Good morning' : 'Good evening')}</h1>
            <span>{now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          </header>

          {resume && (
            <section aria-label={t('Continue Writing')}>
              <h2>{t('Continue Writing')}</h2>
              <button type="button" className="resume" onClick={() => actions.openDocument(resume.projectId, resume.id)}>
                <span className="resume-cover">{resumed && <BookCover project={resumed} />}</span>
                <span className="resume-text">
                  <strong dir="auto">{resume.title}</strong>
                  <small><bdi>{resume.projectTitle}</bdi> · {count(resume.wordCount, 'word')} · {t('Edited {when}', { when: when(resume.updatedAt) })}</small>
                  {resume.excerpt && <span className="excerpt" dir="auto">{resume.excerpt}</span>}
                  <span className="go">{t('Continue writing →')}</span>
                </span>
              </button>
            </section>
          )}

          <section aria-label={t('My Projects')}>
            <div className="shelf-head">
              <h2>{t('My Projects')}</h2>
              {projects.length > 4 && <input dir="auto" value={filter} placeholder={t('Filter projects')} aria-label={t('Filter projects')}
                onChange={(e) => setFilter(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && filter) { e.stopPropagation(); setFilter('') } }} />}
              {projects.length > 1 && <>
                <span className="label">{t('Sort')}</span>
                <Select title={t('Sort')} value={sort} align="right" options={[['edited', t('Last edited')], ['title', t('Title')]]} onChange={(v) => onSort(v as Ui['shelfSort'])} />
              </>}
            </div>
            {!projects.length ? <p className="hint">{t('The shelf is empty.')} <button type="button" className="text-action" onClick={actions.newProject}>{t('Start a project')}</button></p>
              : shown.length ? (
                <div className="shelf">
                  {shown.map(book)}
                  {!needle && <div><button type="button" className="new-book" onClick={actions.newProject}><Icon name="plus" />{t('New project')}</button></div>}
                </div>
              ) : <p className="hint">{t('No project matches.')}</p>}
          </section>

          {!!recent.length && (
            <section aria-label={t('Recent Documents')}>
              <h2>{t('Recent Documents')}</h2>
              <ul className="recent">
                {recent.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => actions.openDocument(d.projectId, d.id)}>
                      <span dir="auto">{d.title}</span><span dir="auto">{d.projectTitle}</span><time dateTime={d.updatedAt}>{when(d.updatedAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
