import { useEffect, useState } from 'react'
import { SearchHit, SearchResult, store } from '../lib/api'
import { FIELDS } from './Characters'
import { t } from '../lib/i18n'

const WHERE = { title: 'Title', text: '', footnote: 'Footnote', note: 'Note' }
const GROUPS: [SearchResult['kind'], string][] = [['manuscript', 'Manuscript'], ['character', 'Characters'], ['notes', 'Project notes'], ['research', 'Research']]
const PARTS: Record<string, string> = { alias: 'Alias', role: 'Role in the story', summary: 'A short description', tags: 'Tags', ...Object.fromEntries(FIELDS) }
const where = (hit: SearchHit, kind: SearchResult['kind']) => hit.kind === 'field' ? PARTS[hit.field] : kind === 'character' ? 'Name' : WHERE[hit.kind]

function Snippet({ hit }: { hit: SearchHit }) {
  const at = hit.snippet.indexOf(hit.match)
  return <span className="snippet" dir="auto">{hit.snippet.slice(0, at)}<mark>{hit.match}</mark>{hit.snippet.slice(at + hit.match.length)}</span>
}

export function Search({ initial, onQuery, onBack, onOpen }: {
  initial: string; onQuery: (q: string) => void; onBack: () => void
  onOpen: (result: SearchResult, hit: SearchHit) => void
}) {
  const [query, setQuery] = useState(initial)
  const [found, setFound] = useState<{ query: string; results: SearchResult[] }>({ query: '', results: [] })
  const [only, setOnly] = useState<SearchResult['kind'] | null>(null)
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => store.search(query).then((results) => { if (current) setFound({ query, results }) }), 180)
    return () => { current = false; clearTimeout(timer) }
  }, [query])

  const groups = GROUPS.filter(([kind]) => found.results.some((r) => r.kind === kind))
  const shown = groups.some(([kind]) => kind === only) ? only : null

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar"><button type="button" className="text-action" onClick={onBack}>{t('← Library')}</button></header>
        <input className="search-field" autoFocus dir="auto" value={query} placeholder={t('Search every project…')} aria-label={t('Search every project')}
          onChange={(e) => { setQuery(e.target.value); onQuery(e.target.value) }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onBack() } }} />
        {found.query.trim().length > 1 && !found.results.length && <p className="hint">{t('Nothing matches “{query}”.', { query: found.query })}</p>}
        {found.results.length > 0 && <div className="chips filters">
          <button type="button" className={!shown ? 'on' : ''} onClick={() => setOnly(null)}>{t('All')} {found.results.length}</button>
          {groups.map(([kind, label]) => <button type="button" key={kind} className={shown === kind ? 'on' : ''} onClick={() => setOnly(kind)}>{t(label)} {found.results.filter((r) => r.kind === kind).length}</button>)}
        </div>}
        {groups.filter(([kind]) => !shown || kind === shown).map(([kind, label]) => (
          <div key={kind}>
            <h2 className="group">{t(label)}</h2>
            {found.results.filter((r) => r.kind === kind).map((r) => (
              <section className="result" key={r.documentId}>
                <h3><bdi>{r.title || t('Unnamed')}</bdi><small><bdi>{r.projectTitle}</bdi></small></h3>
                {r.hits.map((hit, i) => (
                  <button type="button" key={i} onClick={() => onOpen(r, hit)}>
                    {where(hit, r.kind) && <em>{t(where(hit, r.kind))}</em>}<Snippet hit={hit} />
                  </button>
                ))}
              </section>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
