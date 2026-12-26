import { Editor, useEditorState } from '@tiptap/react'
import { FONTS } from '../lib/api'
import { Icon } from './icons'
import { Popover, Select } from './ui'
import { ERASER, HIGHLIGHTS } from '../lib/highlight'

export function Toolbar({ editor, onImage, onNote, onFootnote, pen, color, onPen }: { editor: Editor; onImage: () => void; onNote: () => void; onFootnote: () => void
  pen: boolean; color: string; onPen: (color: string | null) => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const block = e.isActive('heading') ? e.getAttributes('heading') : e.getAttributes('paragraph')
      return {
        style: e.isActive('heading') ? String(e.getAttributes('heading').level) : '0',
        font: e.getAttributes('textStyle').fontFamily ?? '',
        size: e.getAttributes('textStyle').fontSize ?? '',
        bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'),
        align: block.textAlign ?? null, indent: Number(block.indent ?? 0), lineHeight: block.lineHeight ?? '', spaceAfter: block.spaceAfter ?? '',
        bullets: e.isActive('bulletList'), numbers: e.isActive('orderedList'), quote: e.isActive('blockquote'),
        undo: e.can().undo(), redo: e.can().redo(),
        dir: block.dir ?? 'auto',
      }
    },
  })
  const chain = () => editor.chain().focus()
  const button = (title: string, label: React.ReactNode, on: boolean, run: () => void, disabled = false) => (
    <button type="button" className={`tool ${on ? 'on' : ''}`} title={title} aria-label={title} aria-pressed={on} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={run}>{label}</button>
  )
  const block = (attrs: object) => chain().updateAttributes('paragraph', attrs).updateAttributes('heading', attrs).run()
  const indent = (step: number) => {
    if (editor.isActive('listItem')) return step > 0 ? chain().sinkListItem('listItem').run() : chain().liftListItem('listItem').run()
    block({ indent: Math.min(6, Math.max(0, s.indent + step)) || null })
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <div className="toolbar-group" role="group" aria-label="Text style">
      <Select title="Paragraph style" value={s.style} options={[['0', 'Text'], ['1', 'Title'], ['2', 'Heading'], ['3', 'Subheading']]}
        onChange={(v) => { const level = Number(v) as 0 | 1 | 2 | 3; level ? chain().setHeading({ level }).run() : chain().setParagraph().run() }} />
      <Select title="Font for the selected words" value={s.font} options={[['', 'Page font'], ...FONTS.map((f): [string, string] => [f, f])]}
        onChange={(v) => v ? chain().setFontFamily(v).run() : chain().unsetFontFamily().run()} />
      <Select title="Size of the selected words" value={s.size} options={[['', 'Size'], ...[14, 16, 18, 20, 24, 28, 36].map((n): [string, string] => [`${n}px`, String(n)])]}
        onChange={(v) => v ? chain().setFontSize(v).run() : chain().unsetFontSize().run()} />
      </div><span className="toolbar-divider" aria-hidden="true" /><div className="toolbar-group" role="group" aria-label="Text formatting">
      {button('Bold (Ctrl/⌘ B)', <b>B</b>, s.bold, () => chain().toggleBold().run())}
      {button('Italic (Ctrl/⌘ I)', <em>I</em>, s.italic, () => chain().toggleItalic().run())}
      {button('Underline (Ctrl/⌘ U)', <u>U</u>, s.underline, () => chain().toggleUnderline().run())}
      {button('Strikethrough', <s>S</s>, s.strike, () => chain().toggleStrike().run())}
      </div><span className="toolbar-divider" aria-hidden="true" /><div className="toolbar-group" role="group" aria-label="Paragraph layout">
      {(['left', 'center', 'right', 'justify'] as const).map((a) => (
        <span key={a}>{button(`Align ${a}`, <Icon name={a} />, s.align === a, () => s.align === a ? chain().unsetTextAlign().run() : chain().setTextAlign(a).run())}</span>
      ))}
      <Select title="Text direction" value={s.dir} options={[['auto', 'Auto ⇄'], ['rtl', 'Right to left'], ['ltr', 'Left to right']]}
        onChange={(v) => chain().setTextDirection(v as 'auto' | 'rtl' | 'ltr').run()} />
      {button('Indent less', <Icon name="outdent" />, false, () => indent(-1))}
      {button('Indent more', <Icon name="indent" />, false, () => indent(1))}
      <Popover label={<Icon name="spacing" />} title="Line and paragraph spacing">
        {() => <div className="form">
          <label>Line spacing
            <Select title="Line spacing" value={s.lineHeight} options={[['', 'Page default'], ...['1.3', '1.5', '1.8', '2', '2.4'].map((v): [string, string] => [v, v])]}
              onChange={(v) => block({ lineHeight: v || null })} />
          </label>
          <label>Space after
            <Select title="Space after" value={s.spaceAfter} options={[['', 'Page default'], ['0.01', 'None'], ['0.5', 'Small'], ['1.5', 'Large'], ['3', 'Very large']]}
              onChange={(v) => block({ spaceAfter: v || null })} />
          </label>
        </div>}
      </Popover>
      </div><span className="toolbar-divider" aria-hidden="true" /><div className="toolbar-group" role="group" aria-label="Lists and insertions">
      {button('Bulleted list', <Icon name="bullets" />, s.bullets, () => chain().toggleBulletList().run())}
      {button('Numbered list', <Icon name="numbers" />, s.numbers, () => chain().toggleOrderedList().run())}
      {button('Quotation', <Icon name="quote" />, s.quote, () => chain().toggleBlockquote().run())}
      <Popover label={<Icon name="rule" />} title="Insert separator">
        {(close) => <>
          {[['asterism', '⁂  Asterism'], ['dots', '• • •  Dots'], ['line', '———  Line']].map(([variant, label]) => (
            <button type="button" key={variant} onClick={() => { close(); chain().insertContent({ type: 'horizontalRule', attrs: { variant } }).run() }}>{label}</button>
          ))}
        </>}
      </Popover>
      <span className="pen" style={{ '--pen': color === ERASER ? 'transparent' : color } as React.CSSProperties}>
        {button(pen ? 'Stop highlighting (Esc)' : 'Highlighter', <Icon name="highlight" />, pen, () => onPen(pen ? null : color))}
        <Popover label={<Icon name="chevron" />} title="Highlight colour">
          {(close) => <div className="swatches">
            {HIGHLIGHTS.map((h) => <button type="button" key={h.name} title={h.name} aria-label={h.name} className={color === h.color ? 'on' : ''}
              style={{ background: h.color }} onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); onPen(h.color) }} />)}
            <button type="button" className={`eraser ${color === ERASER ? 'on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); onPen(ERASER) }}>Eraser</button>
          </div>}
        </Popover>
      </span>
      {button('Add note (Ctrl/⌘ Alt M)', <Icon name="note" />, false, onNote)}
      {button('Add footnote (Ctrl/⌘ Alt F)', <Icon name="footnote" />, false, onFootnote)}
      {button('Insert image', <Icon name="image" />, false, onImage)}
      </div><span className="toolbar-divider" aria-hidden="true" /><div className="toolbar-group" role="group" aria-label="Undo and redo">
      {button('Undo', <Icon name="undo" />, false, () => chain().undo().run(), !s.undo)}
      {button('Redo', <Icon name="redo" />, false, () => chain().redo().run(), !s.redo)}
      </div>
    </div>
  )
}
