import { ReactNode, useEffect, useRef } from 'react'
import { t } from '../lib/i18n'

export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) box.current?.focus()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // An open list, or a question on top of this dialog, takes Escape first.
      const veils = document.querySelectorAll('.veil')
      if (box.current?.querySelector('.menu') || veils[veils.length - 1] !== box.current?.parentElement) return
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [])
  return (
    <div className="veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header><h2>{title}</h2><button type="button" className="tool" aria-label={t('Close')} onClick={onClose}>×</button></header>
        {children}
      </div>
    </div>
  )
}

export interface Question { title: string; body: string; yes: string; run: () => void }

export function Confirm({ question, onClose }: { question: Question; onClose: () => void }) {
  return (
    <Dialog title={question.title} onClose={onClose}>
      <p dir="auto">{question.body}</p>
      <div className="actions">
        <button type="button" className="text-action quiet" onClick={onClose}>{t('Cancel')}</button>
        <button type="button" className="text-action strong" onClick={() => { onClose(); question.run() }}>{question.yes}</button>
      </div>
    </Dialog>
  )
}
