import { TrashData } from '../lib/api'
import { when } from '../lib/date'

export function Trash({ data, onBack, onRestoreProject, onRestoreDocument, onRestoreBoard }: {
  data: TrashData; onBack: () => void; onRestoreProject: (id: string) => void; onRestoreDocument: (id: string) => void; onRestoreBoard: (id: string) => void
}) {
  const row = (id: string, title: string, about: string, deletedAt: string, restore: () => void) => (
    <li key={id}>
      <span dir="auto" className="what">{title}</span>
      <span dir="auto">{about}</span>
      <time dateTime={deletedAt}>Deleted {when(deletedAt)}</time>
      <button type="button" className="text-action" onClick={restore}>Restore</button>
    </li>
  )
  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar">
          <button type="button" className="text-action" onClick={onBack}>← Library</button>
        </header>
        <h1 className="trash-title">Trash</h1>
        <p className="hint">Deleted work stays here until you restore it.</p>
        {!data.projects.length && !data.documents.length && !data.boards.length && <p className="hint">Nothing has been deleted.</p>}
        <ul className="trash">
          {data.projects.map((p) => row(p.id, p.title, 'Project', p.deletedAt, () => onRestoreProject(p.id)))}
          {data.documents.map((d) => row(d.id, d.title,
            `${d.kind === 'section' ? `Section (${d.pagesInside} inside)` : d.docType} · ${d.projectTitle}`, d.deletedAt, () => onRestoreDocument(d.id)))}
          {data.boards.map((b) => row(b.id, b.title, `Canvas · ${b.projectTitle}`, b.deletedAt, () => onRestoreBoard(b.id)))}
        </ul>
      </div>
    </div>
  )
}
