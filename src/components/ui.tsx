import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons'

export function Popover({ label, title, className = '', align = 'left', children }: {
  label: ReactNode; title: string; className?: string; align?: 'left' | 'right'; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  // Sidebar menus need to escape the scrolling tree, even at its minimum width.
  useLayoutEffect(() => {
    const node = menu.current
    const trigger = ref.current?.querySelector('button')
    if (!open || !node || !trigger?.closest('.sidebar, .panel, .library')) return
    node.popover = 'manual'
    node.showPopover()
    const place = () => {
      const box = trigger.getBoundingClientRect()
      if (node.closest('.select')) node.style.minWidth = box.width + 'px'
      const rtl = getComputedStyle(trigger).direction === 'rtl'
      const left = (align === 'right') !== rtl ? box.right - node.offsetWidth : box.left
      const below = innerHeight - box.bottom - 12
      const above = box.top - 12
      node.style.maxHeight = Math.min(innerHeight * 0.6, Math.max(above, below)) + 'px'
      const up = node.offsetHeight > below && above > below
      node.style.top = (up ? box.top - node.offsetHeight - 4 : box.bottom + 4) + 'px'
      node.style.left = Math.max(8, Math.min(left, innerWidth - node.offsetWidth - 8)) + 'px'
      node.style.right = 'auto'
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(node)
    window.addEventListener('resize', place)
    const scroll = (e: Event) => {
      if (e.target instanceof Element && e.target.contains(trigger)) setOpen(false)
    }
    document.addEventListener('scroll', scroll, true)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', scroll, true)
      if (node.matches(':popover-open')) node.hidePopover()
    }
  }, [open, align])
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true) }
  }, [open])
  return (
    <div className={`popover ${className}`} ref={ref}>
      <button type="button" className="tool" title={title} aria-label={title} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div ref={menu} className={`menu ${align}`}>{children(() => setOpen(false))}</div>}
    </div>
  )
}

export function RenameInput({ value, onDone }: { value: string; onDone: (next: string | null) => void }) {
  const done = useRef(false)
  const finish = (next: string | null) => { if (!done.current) { done.current = true; onDone(next?.trim() || null) } }
  return (
    <input className="rename" dir="auto" autoFocus defaultValue={value} onFocus={(e) => e.target.select()}
      onBlur={(e) => finish(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value)
        if (e.key === 'Escape') { e.stopPropagation(); finish(null) }
      }} />
  )
}

export function Select({ title, value, options, onChange, align }: {
  title: string; value: string; options: [string, string][]; onChange: (value: string) => void; align?: 'left' | 'right'
}) {
  const current = options.find(([v]) => v === value)?.[1] ?? value
  return (
    <Popover className="select" title={title} align={align} label={<><span>{current}</span><Icon name="chevron" /></>}>
      {(close) => <>
        {options.map(([v, label]) => (
          <button type="button" role="option" aria-selected={v === value} className={v === value ? 'on' : ''} key={v}
            onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); onChange(v) }}>{label}</button>
        ))}
      </>}
    </Popover>
  )
}
