import { useState } from 'react'
import { HomeData, ShelfProject, Ui } from '../lib/api'
import { Icon } from './icons'
import { Popover, RenameInput, Select } from './ui'
import { UpdateOffer, UpdatePopup } from './UpdatePopup'
import { BookCover, CLOTHS, cloth } from './BookCover'
import { when } from '../lib/date'
import { count, t } from '../lib/i18n'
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

  function book(p: ShelfProject) {
    return (
      <div className="book" key={p.id}>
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
              const item = (label: string, fn: () => void) => <button type="button" onClick={() => { close(); fn() }}>{label}</button>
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
                {item(t('Delete project'), () => actions.remove(p.id, p.title))}
              </>
            }}
          </Popover>
        </div>
      </div>
    )
  }

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar">
          <img className="mark" src="./mark.png" alt="" /><h1 className="wordmark">{t('Nibras')}</h1>
          <span className="spacer" />
          {!!projects.length && (
            <Popover label={t('New document')} title={t('New document')} align="right">
              {(close) => <>
                <p>{t('In which project?')}</p>
                {projects.map((p) => <button type="button" dir="auto" key={p.id} onClick={() => { close(); actions.newDocument(p.id) }}>{p.title}</button>)}
              </>}
            </Popover>
          )}
          <button type="button" className="text-action" onClick={actions.newProject}>{t('New project')}</button>
          <button type="button" className="text-action quiet" onClick={onSearch}>{t('Search')}</button>
          <button type="button" className="text-action quiet" onClick={onTrash}>{t('Trash')}</button>
          <UpdatePopup offer={offer}><button type="button" className="tool" title={t('Settings')} aria-label={t('Settings')} onClick={onSettings}><Icon name="settings" /></button></UpdatePopup>
          <button type="button" className="tool" title={t(full ? 'Leave full screen (Esc)' : 'Full screen (F11)')} aria-label={t('Full screen')} onClick={onFullScreen}><Icon name={full ? 'exitscreen' : 'fullscreen'} /></button>
          <button type="button" className="tool" title={t('Light or dark')} aria-label={t('Toggle theme')} onClick={onTheme}><Icon name={theme === 'light' ? 'moon' : 'sun'} /></button>
        </header>

        {resume && (() => {
          const project = projects.find((p) => p.id === resume.projectId)
          return (
            <section aria-label={t('Continue Writing')}>
              <h2>{t('Continue Writing')}</h2>
              <button type="button" className="resume" onClick={() => actions.openDocument(resume.projectId, resume.id)}>
                <span className="resume-cover">{project && <BookCover project={project} />}</span>
                <span className="resume-text">
                  <strong dir="auto">{resume.title}</strong>
                  <small><bdi>{resume.projectTitle}</bdi> · {count(resume.wordCount, 'word')} · {t('Edited {when}', { when: when(resume.updatedAt) })}</small>
                  {resume.excerpt && <span className="excerpt" dir="auto">{resume.excerpt}</span>}
                  <span className="go">{t('Continue writing →')}</span>
                </span>
              </button>
            </section>
          )
        })()}

        <section aria-label={t('My Projects')}>
          <h2>{t('My Projects')}</h2>
          {projects.length > 1 && (
            <div className="shelf-tools">
              {projects.length > 4 && <input dir="auto" value={filter} placeholder={t('Filter projects')} aria-label={t('Filter projects')}
                onChange={(e) => setFilter(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && filter) { e.stopPropagation(); setFilter('') } }} />}
              <span className="spacer" />
              <span className="label">{t('Sort')}</span>
              <Select title={t('Sort')} value={sort} align="right" options={[['edited', t('Last edited')], ['title', t('Title')]]} onChange={(v) => onSort(v as Ui['shelfSort'])} />
            </div>
          )}
          {!projects.length ? <p className="hint">{t('The shelf is empty.')} <button type="button" className="text-action" onClick={actions.newProject}>{t('Start a project')}</button></p>
            : shown.length ? <div className="shelf">{shown.map(book)}</div> : <p className="hint">{t('No project matches.')}</p>}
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
  )
}
