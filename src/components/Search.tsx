import { useEffect, useState } from 'react'
import { SearchResult, store } from '../lib/api'
import type { Hit } from '../editor/notes'
import { t } from '../lib/i18n'

const WHERE = { title: 'Title', text: '', footnote: 'Footnote', note: 'Note' }

function Snippet({ hit }: { hit: Hit }) {
  const at = hit.snippet.indexOf(hit.match)
  return <span className="snippet" dir="auto">{hit.snippet.slice(0, at)}<mark>{hit.match}</mark>{hit.snippet.slice(at + hit.match.length)}</span>
}

export function Search({ initial, onQuery, onBack, onOpen }: {
  initial: string; onQuery: (q: string) => void; onBack: () => void
  onOpen: (result: SearchResult, hit: Hit) => void
}) {
  const [query, setQuery] = useState(initial)
  const [found, setFound] = useState<{ query: string; results: SearchResult[] }>({ query: '', results: [] })
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => store.search(query).then((results) => { if (current) setFound({ query, results }) }), 180)
    return () => { current = false; clearTimeout(timer) }
  }, [query])

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-bar"><button type="button" className="text-action" onClick={onBack}>{t('← Library')}</button></header>
        <input className="search-field" autoFocus dir="auto" value={query} placeholder={t('Search every project…')} aria-label={t('Search every project')}
          onChange={(e) => { setQuery(e.target.value); onQuery(e.target.value) }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onBack() } }} />
        {found.query.trim().length > 1 && !found.results.length && <p className="hint">{t('Nothing matches “{query}”.', { query: found.query })}</p>}
        {found.results.map((r) => (
          <section className="result" key={r.documentId}>
            <h3><bdi>{r.title}</bdi><small><bdi>{r.projectTitle}</bdi></small></h3>
            {r.hits.map((hit, i) => (
              <button type="button" key={i} onClick={() => onOpen(r, hit)}>
                {WHERE[hit.kind] && <em>{t(WHERE[hit.kind])}</em>}<Snippet hit={hit} />
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
