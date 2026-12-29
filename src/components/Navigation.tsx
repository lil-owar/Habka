import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { Icon } from './icons'

export type Visit = { view: 'page' | 'board' | 'profile'; id: string } | { view: 'list' | 'map'; id?: undefined }
const same = (a: Visit, b: Visit) => a.view === b.view && a.id === b.id

// Only commit a visit once its screen has opened. Failed saves leave both stacks intact.
export function Navigation({ current, available, open, fail }: {
  current: Visit | null; available: (v: Visit) => boolean
  open: (v: Visit) => Promise<boolean | undefined>; fail: (err: unknown) => void
}) {
  const [history, setHistory] = useState<{ entries: Visit[]; index: number }>({ entries: [], index: -1 })
  const pending = useRef<number | null>(null)
  useLayoutEffect(() => {
    const target = pending.current
    pending.current = null
    if (!current) return
    setHistory(({ entries, index }) => {
      if (target !== null && same(entries[target], current)) return { entries, index: target }
      if (index >= 0 && same(entries[index], current)) return { entries, index }
      const next = [...entries.slice(0, index + 1), current].slice(-100)
      return { entries: next, index: next.length - 1 }
    })
  }, [current?.view, current?.id])

  function find(step: number) {
    for (let i = history.index + step; history.entries[i]; i += step) {
      const visit = history.entries[i]
      if (available(visit) && (!current || !same(visit, current))) return i
    }
    return -1
  }
  const back = find(-1), forward = find(1)
  function go(index: number) {
    if (index < 0 || pending.current !== null) return
    pending.current = index
    open(history.entries[index]).then(switched => {
      if (!switched && pending.current === index) pending.current = null
    }).catch(err => {
      pending.current = null
      fail(err)
    })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('.veil')) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      go(e.key === 'ArrowLeft' ? back : forward)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return <>
    <button type="button" className="tool travel" disabled={back < 0} title={t('Go back') + ' (Alt+←)'} aria-label={t('Go back')} onClick={() => go(back)}><Icon name="back" /></button>
    <button type="button" className="tool travel" disabled={forward < 0} title={t('Go forward') + ' (Alt+→)'} aria-label={t('Go forward')} onClick={() => go(forward)}><Icon name="forward" /></button>
  </>
}
