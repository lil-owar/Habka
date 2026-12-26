import { useState } from 'react'
import { HomeData, ShelfProject, Ui, assetUrl } from '../lib/api'
import { Icon } from './icons'
import { Popover, RenameInput } from './ui'
import { UpdateOffer, UpdatePopup } from './UpdatePopup'
import { when } from '../lib/date'

export interface HomeActions {
  openDocument(projectId: string, documentId: string): void
  openProject(id: string): void
  newProject(): void
  newDocument(projectId: string): void
  rename(id: string, title: string): void
  chooseCover(id: string): void
  removeCover(id: string): void
  remove(id: string, title: string): void
}

const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

export function Home({ data, actions, theme, onTheme, onTrash, onFullScreen, onSearch, onSettings, full, offer }: { data: HomeData; actions: HomeActions; theme: Ui['theme']; onTheme: () => void; onTrash: () => void; onFullScreen: () => void; onSearch: () => void; onSettings: () => void; full: boolean; offer: UpdateOffer }) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const { resume, projects, recent } = data

  function book(p: ShelfProject) {
    return (
      <div className="book" key={p.id}>
        <button type="button" className="cover" aria-label={`Open ${p.title}`} onClick={() => actions.openProject(p.id)}>
          {p.coverId ? <img src={assetUrl(p.coverId)} alt="" /> : <span dir="auto">{p.title}</span>}
        </button>
        <div className="book-line">
          <div>
            {renaming === p.id
              ? <RenameInput value={p.title} onDone={(t) => { setRenaming(null); if (t) actions.rename(p.id, t) }} />
              : <button type="button" className="book-title" dir="auto" title={`Open ${p.title}`} aria-label={`Open project ${p.title}`} onClick={() => actions.openProject(p.id)}>{p.title}</button>}
            <div className="book-meta">{count(p.pages, 'page')} · {count(p.words, 'word')}</div>
            <div className="book-meta">Edited {when(p.updatedAt)}</div>
          </div>
          <Popover label={<Icon name="more" />} title={`Options for ${p.title}`} align="right">
            {(close) => {
              const item = (label: string, fn: () => void) => <button type="button" onClick={() => { close(); fn() }}>{label}</button>
              return <>
                {item(p.coverId ? 'Change cover' : 'Add cover', () => actions.chooseCover(p.id))}
                {p.coverId && item('Remove cover', () => actions.removeCover(p.id))}
                {item('Rename', () => setRenaming(p.id))}
                <hr />
                {item('Delete project', () => actions.remove(p.id, p.title))}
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
          <img className="mark" src="./mark.png" alt="" /><h1 className="wordmark">Nibras</h1>
          <span className="spacer" />
          {!!projects.length && (
            <Popover label="New document" title="New document" align="right">
              {(close) => <>
                <p>In which project?</p>
                {projects.map((p) => <button type="button" dir="auto" key={p.id} onClick={() => { close(); actions.newDocument(p.id) }}>{p.title}</button>)}
              </>}
            </Popover>
          )}
          <button type="button" className="text-action" onClick={actions.newProject}>New project</button>
          <button type="button" className="text-action quiet" onClick={onSearch}>Search</button>
          <button type="button" className="text-action quiet" onClick={onTrash}>Trash</button>
          <UpdatePopup offer={offer}><button type="button" className="tool" title="Settings" aria-label="Settings" onClick={onSettings}><Icon name="settings" /></button></UpdatePopup>
          <button type="button" className="tool" title={full ? 'Leave full screen (Esc)' : 'Full screen (F11)'} aria-label="Full screen" onClick={onFullScreen}><Icon name={full ? 'exitscreen' : 'fullscreen'} /></button>
          <button type="button" className="tool" title="Light or dark" aria-label="Toggle theme" onClick={onTheme}><Icon name={theme === 'light' ? 'moon' : 'sun'} /></button>
        </header>

        {resume && (() => {
          const cover = projects.find((p) => p.id === resume.projectId)?.coverId
          return (
            <section aria-label="Continue writing">
              <h2>Continue Writing</h2>
              <button type="button" className="resume" onClick={() => actions.openDocument(resume.projectId, resume.id)}>
                <span className="resume-cover">{cover ? <img src={assetUrl(cover)} alt="" /> : <span dir="auto">{resume.projectTitle}</span>}</span>
                <span className="resume-text">
                  <strong dir="auto">{resume.title}</strong>
                  <small><bdi>{resume.projectTitle}</bdi> · {count(resume.wordCount, 'word')} · Edited {when(resume.updatedAt)}</small>
                  {resume.excerpt && <span className="excerpt" dir="auto">{resume.excerpt}</span>}
                  <span className="go">Continue writing →</span>
                </span>
              </button>
            </section>
          )
        })()}

        <section aria-label="My Projects">
          <h2>My Projects</h2>
          {projects.length ? <div className="shelf">{projects.map(book)}</div>
            : <p className="hint">The shelf is empty. <button type="button" className="text-action" onClick={actions.newProject}>Start a project</button></p>}
        </section>

        {!!recent.length && (
          <section aria-label="Recent Documents">
            <h2>Recent Documents</h2>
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
