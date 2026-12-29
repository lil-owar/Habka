import { useRef, useState } from 'react'
import type { ProjectGroup, ProjectDetails, ShelfProject } from '../lib/api'
import { errorText, t } from '../lib/i18n'
import { Dialog } from './Dialog'

const types = ['Novel', 'Novella', 'Short story', 'Story collection', 'Poetry collection', 'Screenplay', 'Nonfiction', 'Memoir']
const genres = ['Fantasy', 'Science fiction', 'Mystery', 'Thriller', 'Horror', 'Romance', 'Drama', 'Adventure', 'Historical', 'Crime', 'Comedy', 'Social fiction']
export const classification = (value: string) => types.includes(value) || genres.includes(value) ? t(value) : value
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]

export function ProjectDialog({ project, projects, folders, initialFolder, save, close }: {
  folders: ProjectGroup[]; initialFolder?: string
  project?: ShelfProject; projects: Pick<ShelfProject, 'bookType' | 'genres'>[]; save: (v: ProjectDetails & { groupId?: string }) => Promise<void>; close: () => void
}) {
  const [title, setTitle] = useState(project?.title ?? '')
  const [folder, setFolder] = useState(initialFolder ?? '')
  const [type, setType] = useState(project?.bookType ?? '')
  const [customType, setCustomType] = useState('')
  const [tags, setTags] = useState(project?.genres ?? [])
  const [extra, setExtra] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const typeOptions = unique([...types, ...projects.map(p => p.bookType)])
  const choices = unique([...genres, ...projects.flatMap(p => p.genres), ...tags])
  const added = extra.split(/[,،]/).map(part => part.trim()).filter(Boolean).map(part =>
    choices.find(g => [g, classification(g)].some(v => v.toLowerCase() === part.toLowerCase())) ?? part)
  function add() {
    setTags(unique([...tags, ...added]))
    setExtra('')
  }
  async function submit() {
    if (saving.current || !title.trim()) return
    saving.current = true
    setBusy(true)
    try {
      await save({ groupId: project ? undefined : folder || undefined, title: title.trim(), bookType: type === '__other' ? customType.trim() : type, genres: unique([...tags, ...added]) })
    } catch (err) {
      saving.current = false
      setBusy(false)
      setError(errorText(err))
    }
  }
  return <Dialog title={project ? t('Project details') : t('New project')} onClose={() => !saving.current && close()}>
    <div className="project-fields">
      <label>{t('Project name')}
        <input required dir="auto" autoFocus placeholder={t('Enter a name')} value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <div className="project-selects">
      <label>{t('Book type')}
        <select value={type} onChange={e => setType(e.target.value)}>
          <option value="">{t('Unspecified')}</option>
          {typeOptions.map(v => <option key={v} value={v}>{classification(v)}</option>)}
          <option value="__other">{t('Custom type')}</option>
        </select>
      </label>
      {!project && folders.length > 0 && <label>{t('Project folder')}
        <select className="project-folder" value={folder} onChange={e => setFolder(e.target.value)}>
          <option value="">{t('Outside folders')}</option>
          {folders.map(g => <option key={g.id} value={g.id} dir="auto">{g.name}</option>)}
        </select>
      </label>}
      </div>
      {type === '__other' && <input dir="auto" maxLength={48} aria-label={t('Custom type')} placeholder={t('Custom type')}
        value={customType} onChange={e => setCustomType(e.target.value)} />}
      <fieldset>
        <legend>{t('Genre')} <small>{t('Choose one or more')}</small></legend>
        <div className="genre-choices">
          {choices.map(tag => <button type="button" key={tag} aria-pressed={tags.includes(tag)}
            onClick={() => setTags(tags.includes(tag) ? tags.filter(g => g !== tag) : [...tags, tag])}>
            {tags.includes(tag) && '✓ '}<bdi>{classification(tag)}</bdi>
          </button>)}
        </div>
        <div className="add-genre">
          <input dir="auto" maxLength={80} placeholder={t('Custom genre')} aria-label={t('Custom genre')} value={extra}
            onChange={e => setExtra(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add() }} />
          <button type="button" className="text-action" disabled={!added.length} onClick={add}>{t('Add')}</button>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="text-action quiet" disabled={busy} onClick={close}>{t('Cancel')}</button>
        <button type="button" className="save-project" disabled={!title.trim() || busy} onClick={submit}>{t('Save')}</button>
      </div>
    </div>
  </Dialog>
}
