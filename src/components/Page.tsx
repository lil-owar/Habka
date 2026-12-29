import { useCallback, useEffect, useRef, useState } from 'react'
import { Editor, EditorContent, useEditor } from '@tiptap/react'
import { extensions } from '../editor/extensions'
import { Asset, Doc, Ui, assetUrl } from '../lib/api'
import { importImage, pickImages } from '../lib/images'
import { Toolbar } from './Toolbar'
import { FindBar, FindRequest } from './FindBar'
import { FootPopup, NotePopup } from './NotePopup'
import { ERASER } from '../lib/highlight'
import { when } from '../lib/date'
import { errorText, t } from '../lib/i18n'

export function insertAsset(editor: Editor, asset: Asset, at?: number) {
  const node = { type: 'image', attrs: { src: assetUrl(asset.id), alt: asset.name, width: 100, align: 'center' } }
  const chain = editor.chain().focus()
  if (at === undefined) chain.insertContent(node).run()
  else chain.insertContentAt(at, node).run()
}

// Mounted once per document (keyed by id), so each page has its own undo history.
export function Page({ doc, ui, onChange, onReady, onError, onNote, onFootnote, sheet, pen, onPen, find, onFindClose }: {
  find: FindRequest | null; onFindClose: () => void
  doc: Doc; ui: Ui
  onChange: (patch: object) => void
  onReady: (editor: Editor | null) => void
  onError: (message: string) => void
  onNote: () => void; onFootnote: () => void
  sheet: React.CSSProperties | null // paper dimensions, when shown
  pen: boolean; onPen: (color: string | null) => void
}) {
  const [title, setTitle] = useState(doc.title)
  const [typing, setTyping] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const typewriter = useRef(ui.typewriter)
  typewriter.current = ui.typewriter
  const editorRef = useRef<Editor | null>(null)
  const [peek, setPeek] = useState<{ id?: string; pos?: number; anchor: DOMRect } | null>(null)
  const closePeek = useCallback(() => setPeek(null), [])
  const penOn = useRef(pen)
  penOn.current = pen

  async function addImages(files: File[], at?: number) {
    for (const file of files) {
      try {
        const asset = await importImage(doc.projectId, file)
        if (editorRef.current && !editorRef.current.isDestroyed) insertAsset(editorRef.current, asset, at)
      } catch (error) {
        onError(t('Could not add {name}: {why}', { name: file.name, why: errorText(error) }))
      }
    }
  }
  const imagesIn = (list?: FileList) => [...(list ?? [])].filter((f) => f.type.startsWith('image/'))

  const editor = useEditor({
    extensions,
    content: doc.content,
    textDirection: 'auto', // Arabic and Latin paragraphs each find their own direction
    editorProps: {
      attributes: { class: 'prose', spellcheck: 'true' },
      // Keeps the caret clear of the toolbar floating at the foot of the page.
      scrollThreshold: { top: 24, bottom: 96, left: 0, right: 0 },
      scrollMargin: { top: 24, bottom: 96, left: 0, right: 0 },
      handleClick: (_view, _pos, event) => {
        const word = (event.target as Element).closest?.('span[data-comment]')
        if (word && !penOn.current) setPeek({ id: word.getAttribute('data-comment')!, anchor: word.getBoundingClientRect() })
        return false
      },
      // Handled here so the number is not left selected, where the next key would replace it.
      handleClickOn: (view, _pos, node, nodePos) => {
        if (node.type.name !== 'footnote') return false
        setPeek({ pos: nodePos, anchor: (view.nodeDOM(nodePos) as HTMLElement).getBoundingClientRect() })
        return true
      },
      handlePaste: (view, event, slice) => {
        const files = imagesIn(event.clipboardData?.files)
        if (!files.length) return false
        // The parsed clipboard slice already contains safe rich text and any local images.
        let embedded = 0
        slice.content.descendants(node => { if (node.type.name === 'image') embedded++ })
        if (slice.size) view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView())
        else {
          const text = event.clipboardData?.getData('text/plain')
          if (text?.trim()) view.dispatch(view.state.tr.insertText(text).scrollIntoView())
        }
        if (files.length > embedded) addImages(files.slice(embedded))
        return true
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = imagesIn((event as DragEvent).dataTransfer?.files)
        if (moved || !files.length) return false
        event.preventDefault()
        addImages(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
        return true
      },
    },
    onUpdate: ({ editor }) => {
      setTyping(true)
      onChange({ content: () => editor.getJSON() })
      if (!typewriter.current || !scroller.current || !editor.isFocused) return
      requestAnimationFrame(() => {
        if (editor.isDestroyed || !editor.state.selection.empty) return
        const caret = editor.view.coordsAtPos(editor.state.selection.head)
        const box = scroller.current!.getBoundingClientRect()
        scroller.current!.scrollBy({ top: caret.top - box.top - box.height * 0.45, behavior: 'smooth' })
      })
    },
  })
  editorRef.current = editor

  useEffect(() => { onReady(editor); return () => onReady(null) }, [editor])
  useEffect(() => setTitle(doc.title), [doc.title])

  // With the highlighter on, every selection made with the mouse is painted.
  useEffect(() => {
    if (!editor || !pen) return
    const paint = () => {
      if (editor.isDestroyed) return
      const { from, to, empty } = editor.state.selection
      if (empty) return
      const chain = editor.chain()
      if (ui.highlight === ERASER) chain.unsetHighlight()
      else chain.setHighlight({ color: ui.highlight })
      chain.setTextSelection({ from: to, to }).run()
    }
    let dragging = false
    const down = (e: MouseEvent) => { dragging = editor.view.dom.contains(e.target as Node) && e.button === 0 }
    const up = () => { if (dragging) setTimeout(paint, 10); dragging = false }
    paint() // words already selected when the pen is picked up
    document.addEventListener('mousedown', down)
    document.addEventListener('mouseup', up)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('mouseup', up) }
  }, [editor, pen, ui.highlight])
  useEffect(() => { if (editor && !editor.isDestroyed) editor.view.dom.setAttribute('spellcheck', String(ui.spellcheck)) }, [editor, ui.spellcheck])

  if (!editor) return null
  return (
    <div className={`page-wrap ${typing ? 'typing' : ''} ${pen ? 'painting' : ''}`} onMouseMove={() => typing && setTyping(false)}>
      <Toolbar editor={editor} onImage={async () => addImages(await pickImages())} onNote={onNote} onFootnote={onFootnote}
        pen={pen} color={ui.highlight} onPen={onPen} />
      {find && <FindBar editor={editor} request={find} onClose={onFindClose} />}
      {peek?.id && <NotePopup editor={editor} id={peek.id} anchor={peek.anchor} onClose={closePeek} />}
      {peek?.pos !== undefined && <FootPopup key={peek.pos} editor={editor} pos={peek.pos} anchor={peek.anchor} onClose={closePeek} />}
      <div className="scroller" ref={scroller}>
        <article className={`page ${ui.paragraphStyle} ${sheet ? 'sheet' : ''}`} style={sheet ?? undefined}>
          <p className="kicker">{t(doc.docType)} · {t('Edited {when}', { when: when(doc.updatedAt) })}</p>
          <textarea className="title" dir="auto" rows={1} value={title} aria-label={t('Title')} placeholder={t('Untitled')}
            onChange={(e) => { const t = e.target.value.replace(/\n/g, ''); setTitle(t); onChange({ title: t }) }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor.commands.focus('start') } }} />
          <div className="ornament" aria-hidden />
          <EditorContent editor={editor} className={ui.paragraphStyle === 'indented' ? 'indented-host' : ''} />
        </article>
      </div>
    </div>
  )
}
