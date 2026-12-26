import { useEffect, useRef, useState } from 'react'
import { Editor, useEditorState } from '@tiptap/react'
import { collectNotes, jump, setFoot, setNote } from '../editor/notes'
import { t } from '../lib/i18n'

export function NoteText({ value, label, autoFocus, onChange, onDone }: { value: string; label: string; autoFocus: boolean; onChange: (v: string) => void; onDone: () => void }) {
  const [text, setText] = useState(value)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setText(value), [value])
  useEffect(() => { if (autoFocus) ref.current?.focus() }, [autoFocus])
  return <textarea title={t('Enter to finish, Shift+Enter for a new line')}
    onKeyDown={(e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
      e.preventDefault()
      e.currentTarget.blur()
      onDone()
    }} ref={ref} dir="auto" rows={2} value={text} aria-label={label} placeholder={label}
    onChange={(e) => { setText(e.target.value); onChange(e.target.value) }} />
}

// Back to the page with the cursor after the words, so typing cannot replace them.
const back = (editor: Editor, at: number) => { editor.commands.setTextSelection(at); editor.view.focus() }

export function Notes({ editor, focus }: { editor: Editor; focus: string | null }) {
  const data = useEditorState({ editor, selector: ({ editor: e }) => collectNotes(e) })
  return (
    <div className="notes">
      <h3>{t('Notes on the text')}</h3>
      {!data.notes.length && <p className="hint">{t('Select some words, then press the note button or Ctrl/⌘ Alt M.')}</p>}
      {data.notes.map((n) => (
        <div className="note" key={n.id}>
          <button type="button" className="quote" dir="auto" title={t('Go to this place')} onClick={() => jump(editor, n.from, n.to)}>{n.quote}</button>
          <NoteText value={n.note} label={t('Write a note')} autoFocus={focus === n.id} onChange={(v) => setNote(editor, n.id, v)} onDone={() => back(editor, n.to)} />
          <button type="button" className="drop" onClick={() => setNote(editor, n.id, null)}>{t('Delete note')}</button>
        </div>
      ))}
      <h3>{t('Footnotes')}</h3>
      {!data.feet.length && <p className="hint">{t('Place the cursor, then press the footnote button or Ctrl/⌘ Alt F.')}</p>}
      {data.feet.map((f, i) => (
        <div className="note" key={i}>
          <button type="button" className="quote" title={t('Go to this place')} onClick={() => jump(editor, f.pos, f.pos + 1)}>{t('Footnote {n}', { n: i + 1 })}</button>
          <NoteText value={f.text} label={t('Footnote text')} autoFocus={focus === `foot-${f.pos}`} onChange={(v) => setFoot(editor, f.pos, v)} onDone={() => back(editor, f.pos + 1)} />
          <button type="button" className="drop" onClick={() => setFoot(editor, f.pos, null)}>{t('Delete footnote')}</button>
        </div>
      ))}
    </div>
  )
}
