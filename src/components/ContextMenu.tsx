import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { ContextInfo, bridge } from '../lib/api'
import { t } from '../lib/i18n'

export function ContextMenu({ editor, color, onNote, onFootnote, onReference, onDraft }: { onDraft?: () => void; onReference: (ref: { text?: string; assetId?: string }) => void; color: string; editor: Editor | null; onNote: () => void; onFootnote: () => void }) {
  const [menu, setMenu] = useState<(ContextInfo & { inPage: boolean; assetId?: string }) | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const target = useRef<Element | null>(null)

  useEffect(() => {
    const remember = (e: MouseEvent) => { target.current = e.target as Element }
    document.addEventListener('contextmenu', remember, true)
    bridge.onContextMenu((info) => {
      const inPage = !!target.current?.closest('.ProseMirror')
      // An image in the page, wherever in its frame the click landed.
      const picture = target.current?.closest('.ProseMirror figure')?.querySelector('img')?.getAttribute('src')
      const assetId = picture?.split('/').pop()
      if (info.editable || info.canCopy || assetId) setMenu({ ...info, inPage, assetId })
    })
    return () => document.removeEventListener('contextmenu', remember, true)
  }, [])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key, true)
    document.addEventListener('wheel', away)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('wheel', away)
      window.removeEventListener('blur', close)
    }
  }, [menu])

  // Keep the whole menu on screen.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !menu) return
    el.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - el.offsetWidth - 8))}px`
    el.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - el.offsetHeight - 8))}px`
  }, [menu])

  if (!menu) return null
  const item = (label: string, run: () => void, disabled = false, hint = '') => (
    <button type="button" key={label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => { setMenu(null); run() }}>
      <span>{label}</span><small>{hint}</small>
    </button>
  )
  const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl+'
  const chain = () => editor!.chain().focus()
  return (
    <div className="menu context" ref={ref} role="menu">
      {menu.misspelled && <>
        {menu.suggestions.map((word) => <button type="button" className="suggestion" key={word} dir="auto" onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setMenu(null); bridge.edit('replace', word) }}>{word}</button>)}
        {!menu.suggestions.length && <p>{t('No suggestions')}</p>}
        {item(t('Add to dictionary'), () => bridge.edit('learn', menu.misspelled))}
        <hr />
      </>}
      {item(t('Cut'), () => bridge.edit('cut'), !menu.canCut, `${mod}X`)}
      {item(t('Copy'), () => bridge.edit('copy'), !menu.canCopy, `${mod}C`)}
      {item(t('Paste'), () => bridge.edit('paste'), !menu.canPaste, `${mod}V`)}
      {item(t('Select all'), () => bridge.edit('selectAll'), false, `${mod}A`)}
      {menu.inPage && editor && <>
        <hr />
        {onDraft && !menu.assetId && !editor.state.selection.empty && item(t('Move to draft'), onDraft)}
        {menu.assetId
          ? item(t('Add image to references'), () => onReference({ assetId: menu.assetId }))
          : item(t('Add to references'), () => onReference({ text: editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, '\n') }), editor.state.selection.empty)}
        {item(t(editor.isActive('highlight') ? 'Remove highlight' : 'Highlight'), () => editor.isActive('highlight') ? chain().unsetHighlight().run() : chain().setHighlight({ color }).run(), editor.state.selection.empty && !editor.isActive('highlight'))}
        {item(t('Add note'), onNote, editor.state.selection.empty)}
        {item(t('Add footnote'), onFootnote)}
        <hr />
        {item(t('Right to left'), () => chain().setTextDirection('rtl').run())}
        {item(t('Left to right'), () => chain().setTextDirection('ltr').run())}
        {item(t('Automatic direction'), () => chain().setTextDirection('auto').run())}
      </>}
    </div>
  )
}
