import { useState } from 'react'
import { ProjectGroup, ShelfProject } from '../lib/api'
import { count, t } from '../lib/i18n'
import { BookCover } from './BookCover'

export function ProjectFolders({ groups, projects, open, list }: {
  groups: ProjectGroup[]; projects: ShelfProject[]; open: (id: string) => void; list: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const contents = new Map<string, ShelfProject[]>()
  for (const project of projects) {
    if (!project.groupId) continue
    const books = contents.get(project.groupId) ?? []
    books.push(project)
    contents.set(project.groupId, books)
  }
  return <section className="project-folders">
    <div className="folder-heading">
      <h2>{t('Folders')} · {groups.length}</h2>
      {groups.length > 5 && <button type="button" className="text-action" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? t('Show fewer folders') : t('Show all folders')}</button>}
    </div>
    <div className={list ? 'folders compact' : 'folders'}>
      {(expanded ? groups : groups.slice(0, 5)).map(group => {
        const books = contents.get(group.id) ?? []
        return <button type="button" className="folder" key={group.id} title={group.name} onClick={() => open(group.id)}>
          <span className="folder-art" aria-hidden="true">
            <span className="folder-back" />
            <span className="folder-books">
              {books.slice(0, 3).map(p => <span className="folder-book" key={p.id}><BookCover project={p} /></span>)}
            </span>
            <span className="folder-front"><i /></span>
          </span>
          <span className="folder-name" dir="auto">{group.name}</span>
          <small>{books.length ? count(books.length, 'project') : t('Empty folder')}</small>
        </button>
      })}
    </div>
  </section>
}
