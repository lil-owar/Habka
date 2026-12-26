import { useEffect } from 'react'
import { PAPERS, PageSetup } from '../lib/pages'
import { Select } from './ui'
import { t } from '../lib/i18n'

export function PageSetupDialog({ value, onChange, onClose }: { value: PageSetup; onChange: (next: PageSetup) => void; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('keydown', esc, true)
    return () => document.removeEventListener('keydown', esc, true)
  }, [onClose])
  const set = (patch: Partial<PageSetup>) => onChange({ ...value, ...patch })
  const margin = (label: string, key: 'marginX' | 'marginY') => (
    <label>{label}
      <input type="number" min={8} max={40} defaultValue={value[key]}
        onBlur={(e) => { const n = Math.min(40, Math.max(8, Math.round(Number(e.target.value)) || 23)); e.target.value = String(n); set({ [key]: n }) }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  )
  const check = (label: string, key: 'numbers' | 'sheet') => (
    <label className="check"><input type="checkbox" checked={value[key]} onChange={(e) => set({ [key]: e.target.checked })} />{label}</label>
  )
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog form" role="dialog" aria-label={t('Page setup')}>
        <h2>{t('Page setup')}</h2>
        <label>{t('Paper')}<Select title={t('Paper size')} value={value.size} options={Object.entries(PAPERS).map(([k, p]): [string, string] => [k, t(p.label)])} onChange={(size) => set({ size })} /></label>
        <label>{t('Orientation')}<Select title={t('Orientation')} value={value.landscape ? 'l' : 'p'} options={[['p', t('Portrait')], ['l', t('Landscape')]]} onChange={(v) => set({ landscape: v === 'l' })} /></label>
        {margin(t('Side margins (mm)'), 'marginX')}
        {margin(t('Top and bottom (mm)'), 'marginY')}
        {check(t('Page numbers in PDF and Word'), 'numbers')}
        {check(t('Show the paper while writing'), 'sheet')}
        <p>{t('Applies to this project. Page breaks appear in the exported file.')}</p>
        <button type="button" className="text-action" onClick={onClose}>{t('Done')}</button>
      </div>
    </div>
  )
}
