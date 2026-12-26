import { CHANGELOG } from '../lib/changelog.js'
import { language, locale, t } from '../lib/i18n'

export function PatchNotes({ installed }: { installed?: string }) {
  return (
    <div className="patches">
      {CHANGELOG.map((p) => (
        <article key={p.version ?? 'next'}>
          <h4>
            {p.version ? t('Version {v}', { v: p.version }) : t('Not published yet')}
            {p.date && <time dateTime={p.date}>{new Date(p.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}</time>}
            {p.version === installed && <em>{t('Installed')}</em>}
          </h4>
          <ul>{p[language()].map((line: string) => <li key={line}>{line}</li>)}</ul>
        </article>
      ))}
    </div>
  )
}
