import { useState } from 'react'
import { TrashData } from '../lib/api'
import { when } from '../lib/date'
import { Confirm, Question } from './Dialog'
import { count, t } from '../lib/i18n'

export function Trash({ data, days, onBack, onRestoreProject, onRestoreDocument, onRestoreBoard, onRestoreCharacter, onPurge, onEmpty, onSettings }: {
  days: number; onPurge: (kind: 'project' | 'document' | 'board' | 'character', id: string) => void; onEmpty: () => void; onSettings: () => void
  data: TrashData; onBack: () => void; onRestoreProject: (id: string) => void; onRestoreDocument: (id: string) => void; onRestoreBoard: (id: string) => void; onRestoreCharacter: (id: string) => void
}) {
  const [question, setQuestion] = useState<Question | null>(null)
  const left = (deletedAt: string) => {
    const n = Math.max(0, Math.ceil((Date.parse(deletedAt) + days * 86400000 - Date.now()) / 86400000))
    return n ? t('{n} left', { n: count(n, 'day') }) : t('Removed soon')
  }
  const forever = (body: string, run: () => void) => setQuestion({ title: t('Delete permanently?'), yes: t('Delete permanently'), run, body })
  const row = (kind: 'project' | 'document' | 'board' | 'character', id: string, title: string, about: string, deletedAt: string, restore: () => void, warning = '“{name}” will be gone for good. This cannot be undone.') => (
    <li key={id}>
      <span dir="auto" className="what">{title}</span>
      <span dir="auto">{about}</span>
      <time dateTime={deletedAt}>{t('Deleted {when}', { when: when(deletedAt) })}{days > 0 && <><br />{left(deletedAt)}</>}</time>
      <button type="button" className="text-action" onClick={restore}>{t('Restore')}</button>
      <button type="button" className="text-action quiet" onClick={() => forever(t(warning, { name: title }), () => onPurge(kind, id))}>{t('Delete')}</button>
    </li>
  )
  const total = data.projects.length + data.documents.length + data.boards.length + data.characters.length
  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar">
          <button type="button" className="text-action" onClick={onBack}>{t('← Library')}</button>
        </header>
        <h1 className="trash-title">{t('Trash')}</h1>
        <p className="hint">{days > 0 ? t('Items are deleted permanently after {n}.', { n: count(days, 'day') }) : t('Deleted work stays here until you remove it.')}
          {' '}<button type="button" className="text-action" onClick={onSettings}>{t('Change')}</button>
          {total > 0 && <button type="button" className="text-action" onClick={() => setQuestion({ title: t('Empty the Trash?'), yes: t('Empty Trash'), run: onEmpty, body: t('{n}, with everything inside, will be gone for good. This cannot be undone.', { n: count(total, 'item') }) })}>{t('Empty Trash')}</button>}
        </p>
        {!total && <p className="hint">{t('Nothing has been deleted.')}</p>}
        <ul className="trash">
          {data.projects.map((p) => row('project', p.id, p.title, t('Project'), p.deletedAt, () => onRestoreProject(p.id), '“{name}” and everything in it will be gone for good. This cannot be undone.'))}
          {data.documents.map((d) => row('document', d.id, d.title,
            `${d.kind === 'section' ? t('Section ({n} inside)', { n: d.pagesInside }) : t(d.docType)} · ${d.projectTitle}`, d.deletedAt, () => onRestoreDocument(d.id)))}
          {data.boards.map((b) => row('board', b.id, b.title, `${t('Canvas')} · ${b.projectTitle}`, b.deletedAt, () => onRestoreBoard(b.id)))}
          {data.characters.map((c) => row('character', c.id, c.name || t('Unnamed'), `${t('Character')} · ${c.projectTitle}`, c.deletedAt, () => onRestoreCharacter(c.id)))}
        </ul>
        {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
      </div>
    </div>
  )
}
