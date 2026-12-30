import { useState } from 'react'
import { HomeData, ProjectGroup, ShelfProject } from '../lib/api'
import { t, errorText } from '../lib/i18n'
import { fold } from '../lib/find.js'
import { Dialog } from './Dialog'
import type { HomeActions } from './Home'

export type GroupEdit = { group?: ProjectGroup; project?: ShelfProject }

export function ProjectGroupDialog({ data, edit, actions, close }: {
  data: HomeData; edit: GroupEdit; actions: HomeActions; close: () => void
}) {
  const { group, project } = edit
  const [name, setName] = useState(group?.name ?? '')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(() => new Set(data.projects
    .filter(p => group ? p.groupId === group.id : p.id === project?.id).map(p => p.id)))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const duplicate = data.groups.some(g => g.id !== group?.id && g.name.toLowerCase() === name.trim().toLowerCase())
  const matches = data.projects.filter(p => fold(p.title).out.includes(fold(filter.trim()).out))
  const groups = new Map(data.groups.map(g => [g.id, g.name]))
  async function save() {
    if (!name.trim() || duplicate || saving) return
    setSaving(true)
    try {
      await actions.saveGroup(group?.id ?? null, name.trim(), [...selected])
      close()
    } catch (err) { setError(errorText(err)); setSaving(false) }
  }
  return <Dialog title={group ? t('Edit folder') : t('New folder')} onClose={() => !saving && close()}>
    <form className="group-editor" onSubmit={e => { e.preventDefault(); save() }}>
      <input autoFocus dir="auto" maxLength={80} value={name} aria-label={t('Folder name')} placeholder={t('Folder name')}
        onChange={e => setName(e.target.value)} />
      {duplicate && <p role="alert">{t('This folder name is already used.')}</p>}
      {data.projects.length > 0 && <>
        {data.projects.some(p => selected.has(p.id) && p.groupId && p.groupId !== group?.id) &&
          <p>{t('Selected projects will move here from their current folders.')}</p>}
        {data.projects.length > 5 && <input type="search" dir="auto" value={filter} placeholder={t('Filter projects')}
          aria-label={t('Filter projects')} onChange={e => setFilter(e.target.value)} />}
        <div className="group-members">
          {matches.map(p => <label key={p.id} className="check">
            <input type="checkbox" checked={selected.has(p.id)} onChange={e => {
              const next = new Set(selected)
              if (e.target.checked) next.add(p.id)
              else next.delete(p.id)
              setSelected(next)
            }} />
            <bdi>{p.title}</bdi>
            {p.groupId && p.groupId !== group?.id && <small dir="auto">{groups.get(p.groupId)}</small>}
          </label>)}
          {!matches.length && <p>{t('No project matches.')}</p>}
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="text-action quiet" disabled={saving} onClick={close}>{t('Cancel')}</button>
        <button type="submit" className="text-action strong" disabled={saving || duplicate || !name.trim()}>{t('Save')} ({selected.size})</button>
      </div>
    </form>
  </Dialog>
}
