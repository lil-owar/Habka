import { useEffect, useRef, useState } from 'react'
import { Editor, useEditorState } from '@tiptap/react'
import { findState, replaceAll, replaceCurrent, setQuery, step } from '../editor/find'

export interface FindRequest { replace: boolean; n: number } // n changes each time the shortcut is pressed

export function FindBar({ editor, request, onClose }: { editor: Editor; request: FindRequest; onClose: () => void }) {
  const [query, setText] = useState(() => {
    const { from, to } = editor.state.selection
    const picked = editor.state.doc.textBetween(from, to, '\n')
    return picked.includes('\n') ? '' : picked
  })
  const [replacement, setReplacement] = useState('')
  const [replacing, setReplacing] = useState(request.replace)
  const [done, setDone] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { index, total } = useEditorState({ editor, selector: ({ editor }) => ({ index: findState(editor).index, total: findState(editor).matches.length }) })

  useEffect(() => { setQuery(editor, query) }, [editor, query])
  useEffect(() => () => { if (!editor.isDestroyed) setQuery(editor, '') }, [editor])
  useEffect(() => { if (request.replace) setReplacing(true); input.current?.select() }, [request.n])

  const close = () => { onClose(); editor.commands.focus(undefined, { scrollIntoView: false }) }
  const keys = (enter: (back: boolean) => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close() }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); enter(e.shiftKey) }
  }

  return (
    <div className="findbar" role="search">
      <div>
        <input ref={input} autoFocus dir="auto" aria-label="Find in page" placeholder="Find in page" value={query}
          onChange={(e) => { setText(e.target.value); setDone('') }} onKeyDown={keys((back) => step(editor, back ? -1 : 1))} />
        <output aria-live="polite">{done || (query ? total ? `${index + 1} of ${total}` : 'No matches' : '')}</output>
        <button type="button" className="tool" title="Previous (Shift Enter)" aria-label="Previous match" disabled={!total} onClick={() => step(editor, -1)}>↑</button>
        <button type="button" className="tool" title="Next (Enter)" aria-label="Next match" disabled={!total} onClick={() => step(editor, 1)}>↓</button>
        <button type="button" className={`tool ${replacing ? 'on' : ''}`} title="Replace (Ctrl/⌘ H)" onClick={() => setReplacing(!replacing)}>Replace</button>
        <button type="button" className="tool" title="Close (Esc)" aria-label="Close search" onClick={close}>×</button>
      </div>
      {replacing && <div>
        <input dir="auto" aria-label="Replace with" placeholder="Replace with" value={replacement}
          onChange={(e) => setReplacement(e.target.value)} onKeyDown={keys(() => replaceCurrent(editor, replacement))} />
        <button type="button" className="tool" disabled={!total} onClick={() => replaceCurrent(editor, replacement)}>Replace one</button>
        <button type="button" className="tool" disabled={!total} onClick={() => setDone(`${replaceAll(editor, replacement)} replaced`)}>Replace all</button>
      </div>}
    </div>
  )
}
