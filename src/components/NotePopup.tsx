import { useEffect, useLayoutEffect, useRef } from 'react'
import { Editor, useEditorState } from '@tiptap/react'
import { collectNotes, setFoot, setNote } from '../editor/notes'
import { NoteText } from './Notes'
import { t } from '../lib/i18n'

// A small card placed beside what was clicked; it closes on Esc, scroll or an outside click.
function Popup({ anchor, label, onClose, children }: { anchor: DOMRect; label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const below = anchor.bottom + 8
    el.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - el.offsetWidth - 8))}px`
    el.style.top = `${below + el.offsetHeight > window.innerHeight - 8 ? Math.max(8, anchor.top - el.offsetHeight - 8) : below}px`
  }, [anchor])

  useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('wheel', away)
    document.addEventListener('keydown', esc, true)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('wheel', away)
      document.removeEventListener('keydown', esc, true)
    }
  }, [onClose])

  return <div className="note-popup" ref={ref} role="dialog" aria-label={label}>{children}</div>
}

// Back to the page with the cursor after the marked place.
const back = (editor: Editor, at: number) => { editor.chain().setTextSelection(at).run(); editor.view.focus() }

export function NotePopup({ editor, id, anchor, onClose }: { editor: Editor; id: string; anchor: DOMRect; onClose: () => void }) {
  const note = useEditorState({ editor, selector: ({ editor: e }) => collectNotes(e).notes.find((n) => n.id === id) ?? null })
  if (!note) return null
  return (
    <Popup anchor={anchor} label={t('Note')} onClose={onClose}>
      <NoteText value={note.note} label={t('Write a note')} autoFocus={!note.note}
        onChange={(v) => setNote(editor, id, v)}
        onDone={() => { onClose(); back(editor, note.to) }} />
      <button type="button" className="drop" onClick={() => { setNote(editor, id, null); onClose() }}>{t('Delete note')}</button>
    </Popup>
  )
}

export function FootPopup({ editor, pos, anchor, onClose }: { editor: Editor; pos: number; anchor: DOMRect; onClose: () => void }) {
  const feet = useEditorState({ editor, selector: ({ editor: e }) => collectNotes(e).feet })
  const index = feet.findIndex((f) => f.pos === pos)
  if (index < 0) return null
  return (
    <Popup anchor={anchor} label={t('Footnote')} onClose={onClose}>
      <small>{t('Footnote {n}', { n: index + 1 })}</small>
      <NoteText value={feet[index].text} label={t('Footnote text')} autoFocus={!feet[index].text}
        onChange={(v) => setFoot(editor, pos, v)}
        onDone={() => { onClose(); back(editor, pos + 1) }} />
      <button type="button" className="drop" onClick={() => { setFoot(editor, pos, null); onClose() }}>{t('Delete footnote')}</button>
    </Popup>
  )
}
