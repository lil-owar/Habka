import { useState } from 'react'
import { Editor, useEditorState } from '@tiptap/react'
import { FONTS } from '../lib/fonts'
import { Icon } from './icons'
import { Popover, Select } from './ui'
import { ERASER, HIGHLIGHTS } from '../lib/highlight'
import { t } from '../lib/i18n'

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
  const [more, setMore] = useState(false)
  const chain = () => editor.chain().focus()
  const button = (title: string, label: React.ReactNode, on: boolean, run: () => void, disabled = false) => (
    <button type="button" className={`tool ${on ? 'on' : ''}`} title={t(title)} aria-label={t(title)} aria-pressed={on} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={run}>{label}</button>
  )
  const block = (attrs: object) => chain().updateAttributes('paragraph', attrs).updateAttributes('heading', attrs).run()
  const indent = (step: number) => {
    if (editor.isActive('listItem')) return step > 0 ? chain().sinkListItem('listItem').run() : chain().liftListItem('listItem').run()
    block({ indent: Math.min(6, Math.max(0, s.indent + step)) || null })
  }

  return (
    <div className="dock" role="toolbar" aria-label={t('Formatting')}>
      {more && <div className="toolbar extra">
        <Select title={t('Font for the selected words')} value={s.font} options={[['', t('Page font')], ...FONTS.map((f): [string, string] => [f, f])]}
          onChange={(v) => v ? chain().setFontFamily(v).run() : chain().unsetFontFamily().run()} />
        <Select title={t('Size of the selected words')} value={s.size} options={[['', t('Size')], ...[14, 16, 18, 20, 24, 28, 36].map((n): [string, string] => [`${n}px`, String(n)])]}
          onChange={(v) => v ? chain().setFontSize(v).run() : chain().unsetFontSize().run()} />
        <i />
        {button('Strikethrough', <s>S</s>, s.strike, () => chain().toggleStrike().run())}
        {(['left', 'center', 'right', 'justify'] as const).map((a) => (
          <span key={a}>{button(`Align ${a}`, <Icon name={a} />, s.align === a, () => s.align === a ? chain().unsetTextAlign().run() : chain().setTextAlign(a).run())}</span>
        ))}
        <Select title={t('Text direction')} value={s.dir} options={[['auto', t('Auto ⇄')], ['rtl', t('Right to left')], ['ltr', t('Left to right')]]}
          onChange={(v) => chain().setTextDirection(v as 'auto' | 'rtl' | 'ltr').run()} />
        {button('Indent less', <Icon name="outdent" />, false, () => indent(-1))}
        {button('Indent more', <Icon name="indent" />, false, () => indent(1))}
        <Popover label={<Icon name="spacing" />} title={t('Line and paragraph spacing')}>
          {() => <div className="form">
            <label>{t('Line spacing')}
              <Select title={t('Line spacing')} value={s.lineHeight} options={[['', t('Page default')], ...['1.3', '1.5', '1.8', '2', '2.4'].map((v): [string, string] => [v, v])]}
                onChange={(v) => block({ lineHeight: v || null })} />
            </label>
            <label>{t('Space after')}
              <Select title={t('Space after')} value={s.spaceAfter} options={[['', t('Page default')], ['0.01', t('None')], ['0.5', t('Small')], ['1.5', t('Large')], ['3', t('Very large')]]}
                onChange={(v) => block({ spaceAfter: v || null })} />
            </label>
          </div>}
        </Popover>
        <i />
        {button('Numbered list', <Icon name="numbers" />, s.numbers, () => chain().toggleOrderedList().run())}
        {button('Quotation', <Icon name="quote" />, s.quote, () => chain().toggleBlockquote().run())}
        <Popover label={<Icon name="rule" />} title={t('Insert separator')}>
          {(close) => <>
            {[['asterism', '⁂  Asterism'], ['dots', '• • •  Dots'], ['line', '———  Line']].map(([variant, label]) => (
              <button type="button" key={variant} onClick={() => { close(); chain().insertContent({ type: 'horizontalRule', attrs: { variant } }).run() }}>{t(label)}</button>
            ))}
          </>}
        </Popover>
      </div>}
      <div className="toolbar">
        <Select title={t('Paragraph style')} value={s.style} options={[['0', t('Text')], ['1', t('Title')], ['2', t('Heading')], ['3', t('Subheading')]]}
          onChange={(v) => { const level = Number(v) as 0 | 1 | 2 | 3; level ? chain().setHeading({ level }).run() : chain().setParagraph().run() }} />
        <i />
        {button('Bold (Ctrl/⌘ B)', <b>B</b>, s.bold, () => chain().toggleBold().run())}
        {button('Italic (Ctrl/⌘ I)', <em>I</em>, s.italic, () => chain().toggleItalic().run())}
        {button('Underline (Ctrl/⌘ U)', <u>U</u>, s.underline, () => chain().toggleUnderline().run())}
        <span className="pen" style={{ '--pen': color === ERASER ? 'transparent' : color } as React.CSSProperties}>
          {button(pen ? 'Stop highlighting (Esc)' : 'Highlighter', <Icon name="highlight" />, pen, () => onPen(pen ? null : color))}
          <Popover label={<Icon name="chevron" />} title={t('Highlight colour')}>
            {(close) => <div className="swatches">
              {HIGHLIGHTS.map((h) => <button type="button" key={h.name} title={t(h.name)} aria-label={t(h.name)} className={color === h.color ? 'on' : ''}
                style={{ background: h.color }} onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); onPen(h.color) }} />)}
              <button type="button" className={`eraser ${color === ERASER ? 'on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); onPen(ERASER) }}>{t('Eraser')}</button>
            </div>}
          </Popover>
        </span>
        {button('Bulleted list', <Icon name="bullets" />, s.bullets, () => chain().toggleBulletList().run())}
        <i />
        {button('Add note (Ctrl/⌘ Alt M)', <Icon name="note" />, false, onNote)}
        {button('Add footnote (Ctrl/⌘ Alt F)', <Icon name="footnote" />, false, onFootnote)}
        {button('Insert image', <Icon name="image" />, false, onImage)}
        <i />
        {button('Undo', <Icon name="undo" />, false, () => chain().undo().run(), !s.undo)}
        {button('Redo', <Icon name="redo" />, false, () => chain().redo().run(), !s.redo)}
        <i />
        <button type="button" className={`tool ${more ? 'on' : ''}`} title={t('More formatting')} aria-label={t('More formatting')} aria-expanded={more}
          onMouseDown={(e) => e.preventDefault()} onClick={() => setMore(!more)}><Icon name="more" /></button>
      </div>
    </div>
  )
}
