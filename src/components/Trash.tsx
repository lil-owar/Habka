import { useState } from 'react'
import { TrashData } from '../lib/api'
import { when } from '../lib/date'
import { Confirm, Question } from './Dialog'

export function Trash({ data, days, onBack, onRestoreProject, onRestoreDocument, onRestoreBoard, onPurge, onEmpty, onSettings }: {
  days: number; onPurge: (kind: 'project' | 'document' | 'board', id: string) => void; onEmpty: () => void; onSettings: () => void
  data: TrashData; onBack: () => void; onRestoreProject: (id: string) => void; onRestoreDocument: (id: string) => void; onRestoreBoard: (id: string) => void
}) {
  const [question, setQuestion] = useState<Question | null>(null)
  const left = (deletedAt: string) => {
    const n = Math.max(0, Math.ceil((Date.parse(deletedAt) + days * 86400000 - Date.now()) / 86400000))
    return n ? `${n} ${n === 1 ? 'day' : 'days'} left` : 'Removed soon'
  }
  const forever = (title: string, about: string, run: () => void) =>
    setQuestion({ title: 'Delete permanently?', yes: 'Delete permanently', run, body: `“${title}” ${about} This cannot be undone.` })
  const row = (kind: 'project' | 'document' | 'board', id: string, title: string, about: string, deletedAt: string, restore: () => void, warning = 'will be gone for good.') => (
    <li key={id}>
      <span dir="auto" className="what">{title}</span>
      <span dir="auto">{about}</span>
      <time dateTime={deletedAt}>Deleted {when(deletedAt)}{days > 0 && <><br />{left(deletedAt)}</>}</time>
      <button type="button" className="text-action" onClick={restore}>Restore</button>
      <button type="button" className="text-action quiet" onClick={() => forever(title, warning, () => onPurge(kind, id))}>Delete</button>
    </li>
  )
  const total = data.projects.length + data.documents.length + data.boards.length
  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar">
          <button type="button" className="text-action" onClick={onBack}>← Library</button>
        </header>
        <h1 className="trash-title">Trash</h1>
        <p className="hint">{days > 0 ? `Items are deleted permanently after ${days} days.` : 'Deleted work stays here until you remove it.'}
          {' '}<button type="button" className="text-action" onClick={onSettings}>Change</button>
          {total > 0 && <button type="button" className="text-action" onClick={() => setQuestion({ title: 'Empty the Trash?', yes: 'Empty Trash', run: onEmpty, body: `${total} ${total === 1 ? 'item' : 'items'}, with everything inside, will be gone for good. This cannot be undone.` })}>Empty Trash</button>}
        </p>
        {!data.projects.length && !data.documents.length && !data.boards.length && <p className="hint">Nothing has been deleted.</p>}
        <ul className="trash">
          {data.projects.map((p) => row('project', p.id, p.title, 'Project', p.deletedAt, () => onRestoreProject(p.id), 'and all its pages and canvases will be gone for good.'))}
          {data.documents.map((d) => row('document', d.id, d.title,
            `${d.kind === 'section' ? `Section (${d.pagesInside} inside)` : d.docType} · ${d.projectTitle}`, d.deletedAt, () => onRestoreDocument(d.id)))}
          {data.boards.map((b) => row('board', b.id, b.title, `Canvas · ${b.projectTitle}`, b.deletedAt, () => onRestoreBoard(b.id)))}
        </ul>
        {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
      </div>
    </div>
  )
}
