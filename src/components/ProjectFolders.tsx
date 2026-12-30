import { useEffect, useRef, useState } from 'react'
import { ProjectGroup, ShelfProject } from '../lib/api'
import { count, t } from '../lib/i18n'
import { Icon } from './icons'
import { BookCover } from './BookCover'

export function ProjectFolders({ groups, projects, open, list, create }: {
  groups: ProjectGroup[]; projects: ShelfProject[]; open: (id: string) => void; list: boolean; create: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const wheelTime = useRef(-Infinity)
  const row = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(5)
  const [start, setStart] = useState(0)
  const limit = Math.max(0, groups.length - columns)
  const offset = Math.min(limit, start)
  const visible = expanded ? groups : groups.slice(offset, offset + columns)
  useEffect(() => {
    const el = row.current!
    const resize = new ResizeObserver(([entry]) => {
      setColumns(list ? 5 : Math.max(1, Math.min(5, Math.floor((entry.contentRect.width + 20) / 158))))
    })
    resize.observe(el)
    return () => resize.disconnect()
  }, [list])
  const groupIds = groups.map(g => g.id).join(',')
  useEffect(() => { setStart(0); setExpanded(false) }, [groupIds, list])
  useEffect(() => {
    if (expanded || !limit || list) return
    const el = row.current!
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1
      const step = Math.sign(horizontal ? event.deltaX * sign : event.deltaY)
      if (!step) return
      if (event.timeStamp - wheelTime.current < 180) { event.preventDefault(); return }
      const next = Math.max(0, Math.min(limit, offset + step))
      if (offset === next) return
      event.preventDefault()
      wheelTime.current = event.timeStamp
      setStart(next)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [expanded, limit, list, offset])
  const contents = new Map<string, ShelfProject[]>()
  for (const project of projects) {
    if (!project.groupId) continue
    const books = contents.get(project.groupId) ?? []
    books.push(project)
    contents.set(project.groupId, books)
  }
  return <section className="project-folders">
    <div className="folder-heading">
      {!!groups.length && <h2>{t('Folders')} <small>{groups.length}</small></h2>}
      {!!limit && <button type="button" className="text-action" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? t('Show fewer folders') : t('Show all folders')}</button>}
      {!!limit && !expanded && <div className="folder-arrows">
        <button type="button" className="tool" title={t('Previous folders')} aria-label={t('Previous folders')}
          disabled={!offset} onClick={() => setStart(Math.max(0, offset - columns))}><Icon name="back" /></button>
        <button type="button" className="tool" title={t('Next folders')} aria-label={t('Next folders')}
          disabled={offset >= limit} onClick={() => setStart(Math.min(limit, offset + columns))}><Icon name="forward" /></button>
      </div>}
      <button type="button" className="text-action new-group" onClick={create}><Icon name="plus" />{t('New folder')}</button>
    </div>
    <div ref={row} className={list ? 'folders compact' : 'folders'} style={list ? undefined : { gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))' }}>
      {visible.map(group => {
        const books = contents.get(group.id) ?? []
        return <button type="button" className="folder" data-tone={parseInt(group.id.slice(0, 4), 16) % 5} key={group.id} title={group.name} onClick={() => open(group.id)}>
          <span className="folder-art" aria-hidden="true">
            <span className="folder-back" />
            <span className="folder-books">
              {books.slice(0, 3).map(p => <span className="folder-book" key={p.id}><BookCover project={p} /></span>)}
            </span>
          </span>
          <span className="folder-front">
            <svg aria-hidden="true" className="folder-tab" viewBox="0 0 160 20" preserveAspectRatio="none">
              <path d="M0 20V9Q0 1 9 1H53C62 1 63 11 73 11H151Q160 11 160 20Z" />
            </svg>
            <span className="folder-name" dir="auto">{group.name}</span>
            <small>{books.length ? count(books.length, 'project') : t('Empty folder')}</small>
            <Icon name="chevron" />
          </span>
        </button>
      })}
    </div>
  </section>
}
