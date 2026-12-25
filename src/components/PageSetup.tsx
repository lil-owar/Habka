import { useEffect } from 'react'
import { PAPERS, PageSetup } from '../lib/pages'
import { Select } from './ui'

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
      <div className="dialog form" role="dialog" aria-label="Page setup">
        <h2>Page setup</h2>
        <label>Paper<Select title="Paper size" value={value.size} options={Object.entries(PAPERS).map(([k, p]): [string, string] => [k, p.label])} onChange={(size) => set({ size })} /></label>
        <label>Orientation<Select title="Orientation" value={value.landscape ? 'l' : 'p'} options={[['p', 'Portrait'], ['l', 'Landscape']]} onChange={(v) => set({ landscape: v === 'l' })} /></label>
        {margin('Side margins (mm)', 'marginX')}
        {margin('Top and bottom (mm)', 'marginY')}
        {check('Page numbers in PDF and Word', 'numbers')}
        {check('Show the paper while writing', 'sheet')}
        <p>Applies to this project. Page breaks appear in the exported file.</p>
        <button type="button" className="text-action" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
