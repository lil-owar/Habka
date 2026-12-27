import { useState } from 'react'
import { Cast, Character, LinkInput, Relationship, assetUrl } from '../lib/api'
import { fold } from '../lib/find.js'
import { importImage, pickImages } from '../lib/images'
import { errorText, t } from '../lib/i18n'
import { Dialog } from './Dialog'
import { Icon } from './icons'
import { Popover, Select } from './ui'

export interface CastActions {
  open(id: string): void
  list(): void
  map(): void
  create(): void
  change(id: string, patch: Partial<Character>): void
  remove(id: string): void
  move(id: string, direction: -1 | 1): void
  link(input: LinkInput): void
  saveLink(id: string, input: LinkInput): void
  unlink(link: Relationship): void
  fail(message: string): void
}

// Suggestions only: a writer can type any tag or kind of relationship.
export const TAGS = ['Main', 'Secondary', 'Minor']
export const TYPES = ['Family', 'Friendship', 'Enmity', 'Love', 'Work', 'Kinship', 'Politics', 'Unknown']
export const FIELDS: [string, string][] = [
  ['appearance', 'Appearance'], ['personality', 'Personality and temperament'], ['background', 'Background and history'],
  ['goals', 'Goals and motives'], ['strengths', 'Strengths and weaknesses'], ['fears', 'Fears'], ['secrets', 'Secrets'],
  ['notes', 'Writer’s notes'], ['free', 'Free notes'],
]

export const nameOf = (c: Character | undefined) => c?.name.trim() || t('Unnamed')
export const matches = (c: Character, query: string) => fold(`${c.name} ${c.alias}`).out.includes(fold(query.trim()).out)

export function Face({ character, className = '' }: { character: Character; className?: string }) {
  return (
    <span className={`face ${className}`} aria-hidden>
      {character.portraitId ? <img src={assetUrl(character.portraitId)} alt="" draggable={false} /> : <span>{[...nameOf(character)][0]}</span>}
    </span>
  )
}

export function CastList({ cast, view, onView, actions }: { cast: Cast; view: 'list' | 'cards'; onView: (v: 'list' | 'cards') => void; actions: CastActions }) {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const tags = [...new Set([...TAGS, ...cast.characters.flatMap((c) => c.tags)])]
  const shown = cast.characters.filter((c) => matches(c, query) && (!tag || c.tags.includes(tag)))
  return (
    <div className="cast">
      <div className="cast-inner">
        <header className="cast-head">
          <h1>{t('Characters')}</h1>
          <button type="button" className="text-action" onClick={actions.map}>{t('Relationship map')}</button>
          <button type="button" className="solid" onClick={actions.create}><Icon name="plus" />{t('New character')}</button>
        </header>
        {cast.characters.length > 0 && <div className="cast-tools">
          <input type="search" dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search by name')} aria-label={t('Search by name')} />
          <div className="chips">
            {[null, ...tags].map((key) => <button type="button" key={key ?? ''} className={tag === key ? 'on' : ''} onClick={() => setTag(key)}>{key ? t(key) : t('All')}</button>)}
          </div>
          <button type="button" className="text-action quiet" onClick={() => onView(view === 'list' ? 'cards' : 'list')}>{t(view === 'list' ? 'Show as cards' : 'Show as a list')}</button>
        </div>}
        {!cast.characters.length && <p className="cast-empty">{t('No one here yet. Add a character when your story needs one.')}</p>}
        {cast.characters.length > 0 && !shown.length && <p className="cast-empty">{t('No matches')}</p>}
        <ul className={`cast-${view}`}>
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" className="person" onClick={() => actions.open(c.id)}>
                <Face character={c} />
                <span className="who">
                  <strong dir="auto">{nameOf(c)}</strong>
                  <span dir="auto">{c.summary || c.role}</span>
                </span>
                {c.tags[0] && <em>{t(c.tags[0])}</em>}
              </button>
              <Popover label={<Icon name="more" />} title={t('Options for {name}', { name: nameOf(c) })} className="row-menu" align="right">
                {(close) => <>
                  <button type="button" onClick={() => { close(); actions.move(c.id, -1) }}>{t('Move up')}</button>
                  <button type="button" onClick={() => { close(); actions.move(c.id, 1) }}>{t('Move down')}</button>
                  <hr />
                  <button type="button" onClick={() => { close(); actions.remove(c.id) }}>{t('Delete')}</button>
                </>}
              </Popover>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function Profile({ character, cast, actions }: { character: Character; cast: Cast; actions: CastActions }) {
  // A field stays on the page once it has been asked for, even while empty.
  const [added, setAdded] = useState<string[]>([])
  const [tag, setTag] = useState('')
  const [link, setLink] = useState<Relationship | 'new' | null>(null)
  const set = (patch: Partial<Character>) => actions.change(character.id, patch)
  const toggle = (value: string) => set({ tags: character.tags.includes(value) ? character.tags.filter((x) => x !== value) : [...character.tags, value] })
  const shown = FIELDS.filter(([key]) => character.fields[key] || added.includes(key))
  const hidden = FIELDS.filter((f) => !shown.includes(f))
  const links = cast.relationships.filter((r) => r.fromId === character.id || r.toId === character.id)
  const person = (id: string) => cast.characters.find((c) => c.id === id)

  async function portrait() {
    const [file] = await pickImages()
    if (!file) return
    try { set({ portraitId: (await importImage(character.projectId, file)).id }) }
    catch (e) { actions.fail(t('Could not add {name}: {why}', { name: file.name, why: errorText(e) })) }
  }

  return (
    <div className="cast">
      <div className="cast-inner profile">
        <button type="button" className="text-action quiet back" onClick={actions.list}>{t('All characters')}</button>
        <header>
          <div className="portrait">
            <button type="button" onClick={portrait} title={t(character.portraitId ? 'Change picture' : 'Add a picture')} aria-label={t(character.portraitId ? 'Change picture' : 'Add a picture')}>
              {character.portraitId ? <img src={assetUrl(character.portraitId)} alt="" /> : <span>{t('Add a picture')}</span>}
            </button>
            {character.portraitId && <button type="button" className="text-action quiet" onClick={() => set({ portraitId: null })}>{t('Remove picture')}</button>}
          </div>
          <div className="intro">
            <input className="name" dir="auto" autoFocus={!character.name} value={character.name} placeholder={t('Name')} aria-label={t('Name')} onChange={(e) => set({ name: e.target.value })} />
            <div className="line">
              <input dir="auto" value={character.alias} placeholder={t('Alias')} aria-label={t('Alias')} onChange={(e) => set({ alias: e.target.value })} />
              <input dir="auto" value={character.role} placeholder={t('Role in the story')} aria-label={t('Role in the story')} onChange={(e) => set({ role: e.target.value })} />
            </div>
            <textarea dir="auto" value={character.summary} placeholder={t('A short description')} aria-label={t('A short description')} onChange={(e) => set({ summary: e.target.value })} />
            <div className="chips">
              {[...new Set([...TAGS, ...cast.characters.flatMap((c) => c.tags)])].map((value) => (
                <button type="button" key={value} aria-pressed={character.tags.includes(value)} className={character.tags.includes(value) ? 'on' : ''} onClick={() => toggle(value)}>{t(value)}</button>
              ))}
              <input dir="auto" value={tag} placeholder={t('Another tag…')} aria-label={t('Another tag…')} onChange={(e) => setTag(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { if (!character.tags.includes(tag.trim())) toggle(tag.trim()); setTag('') } }} />
            </div>
          </div>
        </header>

        {shown.map(([key, label]) => (
          <section key={key}>
            <h2>{t(label)}</h2>
            <textarea dir="auto" autoFocus={added.includes(key) && !character.fields[key]} value={character.fields[key] ?? ''} aria-label={t(label)}
              onFocus={() => setAdded((a) => a.includes(key) ? a : [...a, key])}
              onChange={(e) => set({ fields: { ...character.fields, [key]: e.target.value } })} />
          </section>
        ))}
        {hidden.length > 0 && <div className="add-fields">
          <span>{t('Add to the profile')}</span>
          {hidden.map(([key, label]) => <button type="button" key={key} onClick={() => setAdded((a) => [...a, key])}>+ {t(label)}</button>)}
        </div>}

        <section>
          <h2>{t('Relationships')}</h2>
          <ul className="ties">
            {links.map((r) => {
              const other = r.fromId === character.id ? r.toId : r.fromId
              return (
                <li key={r.id}>
                  <button type="button" className="who" dir="auto" onClick={() => actions.open(other)}>{nameOf(person(other))}</button>
                  <span className="kind">{t(r.type)}{r.directed && <small> {t(r.fromId === character.id ? '(from this side)' : '(from their side)')}</small>}</span>
                  <span className="about" dir="auto">{r.description}</span>
                  <button type="button" className="text-action quiet" onClick={() => setLink(r)}>{t('Edit')}</button>
                  <button type="button" className="text-action quiet" onClick={() => actions.unlink(r)}>{t('Delete')}</button>
                </li>
              )
            })}
          </ul>
          {cast.characters.length > 1
            ? <button type="button" className="text-action" onClick={() => setLink('new')}>+ {t('New relationship')}</button>
            : <p className="cast-empty">{t('Add another character to connect them.')}</p>}
        </section>

        <button type="button" className="text-action quiet remove" onClick={() => actions.remove(character.id)}>{t('Delete character')}</button>
      </div>
      {link && <RelationshipDialog cast={cast} link={link === 'new' ? null : link} from={character.id} actions={actions} onClose={() => setLink(null)} />}
    </div>
  )
}

export function RelationshipDialog({ cast, link, from, actions, onClose }: {
  cast: Cast; link: Relationship | null; from?: string; actions: CastActions; onClose: () => void
}) {
  const [fromId, setFrom] = useState(link?.fromId ?? from ?? cast.characters[0].id)
  const [toId, setTo] = useState(link?.toId ?? cast.characters.find((c) => c.id !== fromId)!.id)
  const [type, setType] = useState(link?.type ?? 'Friendship')
  const [description, setDescription] = useState(link?.description ?? '')
  const [directed, setDirected] = useState(link?.directed ?? false)
  const people = cast.characters.map((c): [string, string] => [c.id, nameOf(c)])
  const types = [...new Set([...TYPES, ...cast.relationships.map((r) => r.type)])]
  const valid = fromId !== toId && type.trim()
  return (
    <Dialog title={t(link ? 'Edit relationship' : 'New relationship')} onClose={onClose}>
      <form className="tie-form" onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        const input = { fromId, toId, type: type.trim(), description, directed }
        if (link) actions.saveLink(link.id, input)
        else actions.link(input)
        onClose()
      }}>
        <div className="pair">
          <Select title={t('First character')} value={fromId} options={people} onChange={setFrom} />
          <button type="button" className="tool" title={t('Swap')} aria-label={t('Swap')} onClick={() => { setFrom(toId); setTo(fromId) }}>⇄</button>
          <Select title={t('Second character')} value={toId} options={people} onChange={setTo} />
        </div>
        <div className="chips">
          {types.map((v) => <button type="button" key={v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{t(v)}</button>)}
        </div>
        <input dir="auto" value={types.includes(type) ? '' : type} placeholder={t('Or name your own kind…')} aria-label={t('Or name your own kind…')} onChange={(e) => setType(e.target.value)} />
        <textarea dir="auto" value={description} placeholder={t('What is between them? (optional)')} aria-label={t('Description')} onChange={(e) => setDescription(e.target.value)} />
        <label className="check"><input type="checkbox" checked={directed} onChange={(e) => setDirected(e.target.checked)} />{t('One-sided: from the first to the second')}</label>
        <div className="actions">
          <button type="button" className="text-action quiet" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="text-action strong" disabled={!valid}>{t('Save')}</button>
        </div>
      </form>
    </Dialog>
  )
}

// The narrow companion beside the page: a name, what matters about them, and no more.
export function CastPeek({ cast, onOpen, onClose }: { cast: Cast; onOpen: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const person = cast.characters.find((c) => c.id === chosen)
  const links = person ? cast.relationships.filter((r) => r.fromId === person.id || r.toId === person.id) : []
  return (
    <aside className="panel peek" aria-label={t('Characters')}>
      <div className="peek-head">
        <input type="search" dir="auto" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search by name')} aria-label={t('Search by name')} />
        <button type="button" className="tool" title={t('Close')} aria-label={t('Close')} onClick={onClose}>×</button>
      </div>
      <ul className="peek-names">
        {cast.characters.filter((c) => matches(c, query)).map((c) => (
          <li key={c.id}><button type="button" className={c.id === chosen ? 'on' : ''} onClick={() => setChosen(c.id)}><Face character={c} className="small" /><span dir="auto">{nameOf(c)}</span></button></li>
        ))}
      </ul>
      {!cast.characters.length && <p className="hint">{t('No one here yet. Add a character when your story needs one.')}</p>}
      {person && <div className="peek-card">
        <h3 dir="auto">{nameOf(person)}</h3>
        {(person.alias || person.role) && <p className="sub" dir="auto">{[person.alias, person.role].filter(Boolean).join(' · ')}</p>}
        {person.summary && <p dir="auto">{person.summary}</p>}
        {FIELDS.filter(([key]) => person.fields[key]).map(([key, label]) => <div key={key}><h4>{t(label)}</h4><p dir="auto">{person.fields[key]}</p></div>)}
        {links.length > 0 && <div><h4>{t('Relationships')}</h4>
          {links.map((r) => <p key={r.id} dir="auto">{nameOf(cast.characters.find((c) => c.id === (r.fromId === person.id ? r.toId : r.fromId)))} · {t(r.type)}</p>)}
        </div>}
        <button type="button" className="text-action" onClick={() => onOpen(person.id)}>{t('Open the full profile')}</button>
      </div>}
    </aside>
  )
}
