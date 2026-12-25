// Turns a saved document into HTML or DOCX. Images are embedded so the
// exported file stands on its own.
const fs = require('node:fs')
const path = require('node:path')
const docx = require('docx')

const ASSET = /mihbar-asset:\/\/a\/([0-9a-f-]{36})/g
const FAMILIES = {
  Literata: 'literata', 'EB Garamond': 'eb-garamond', Lora: 'lora', Amiri: 'amiri', Inter: 'inter',
}
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function fontCss(families) {
  const base = path.join(__dirname, '..', 'node_modules', '@fontsource')
  let css = ''
  for (const family of families) {
    const slug = FAMILIES[family]
    if (!slug) continue
    for (const subset of family === 'Amiri' ? ['arabic', 'latin'] : ['latin', 'latin-ext']) {
      for (const [weight, style] of [[400, 'normal'], [400, 'italic'], [700, 'normal']]) {
        const file = path.join(base, slug, 'files', `${slug}-${subset}-${weight}-${style}.woff2`)
        if (!fs.existsSync(file)) continue
        const range = subset === 'arabic' ? 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF'
          : subset === 'latin' ? 'U+0000-00FF,U+2000-206F' : 'U+0100-024F,U+1E00-1EFF'
        css += `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};unicode-range:${range};src:url(data:font/woff2;base64,${fs.readFileSync(file).toString('base64')}) format('woff2')}`
      }
    }
  }
  return css
}

function buildHtml({ title, bodyHtml, font, paragraphStyle, store }) {
  const body = prepareNotes(bodyHtml).replace(ASSET, (match, id) => {
    const asset = store.getAsset(id)
    return asset && fs.existsSync(asset.path) ? `data:${asset.mime};base64,${fs.readFileSync(asset.path).toString('base64')}` : ''
  })
  const used = new Set([font, 'Amiri', ...Object.keys(FAMILIES).filter((f) => body.includes(f))])
  const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.css'), 'utf8')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>
${fontCss(used)}
:root{--ink:#222;--muted:#666;--rule:#ccc;--accent:#8E3B2F}
body{margin:0 auto;max-width:36em;padding:3em 1.5em;color:var(--ink);font:12pt/1.65 '${escape(font)}','Amiri',Georgia,serif}
h1.doc-title{text-align:center;font-weight:400;font-size:2.2em;margin:0 0 1.6em}
${content}
@media print{body{max-width:none;padding:0}img{break-inside:avoid}h1,h2,h3{break-after:avoid}}
</style></head><body><h1 class="doc-title" dir="auto">${escape(title)}</h1><div class="prose ${paragraphStyle === 'indented' ? 'indented' : ''}">${body}</div></body></html>`
}

// Footnotes become numbered references with a list at the end; private notes are removed.
const TAG = (name) => new RegExp(`<${name}(?:\\s+[\\w-]+="[^"]*")*\\s*>`, 'g')
function prepareNotes(html) {
  const feet = []
  const body = html
    .replace(TAG('span'), (tag) => tag.includes('data-comment="') ? '<span>' : tag)
    .replace(new RegExp(TAG('sup').source + '</sup>', 'g'), (tag) => {
      const text = tag.match(/data-footnote="([^"]*)"/)
      if (!text) return tag
      feet.push(text[1].replace(/</g, '&lt;').replace(/>/g, '&gt;'))
      return `<sup><a href="#fn${feet.length}" id="ref${feet.length}">${feet.length}</a></sup>`
    })
  const list = feet.map((t, i) => `<li id="fn${i + 1}" dir="auto">${t} <a href="#ref${i + 1}">↩</a></li>`).join('')
  return body + (feet.length ? `<ol class="footnotes">${list}</ol>` : '')
}

// Word only offers named highlight colours.
const highlightName = (color = '') => color.startsWith('rgba(110') ? 'green' : color.startsWith('rgba(80') ? 'cyan' : color.startsWith('rgba(230') ? 'magenta' : 'yellow'

const RTL = /^[^\p{L}]*[\u0590-\u08FF\uFB1D-\uFEFF]/u
const textOf = (n) => n.type === 'text' ? n.text : (n.content || []).map(textOf).join('')

function buildDocx({ title, content, font, store, page = { width: 210, height: 297, marginX: 23, marginY: 23 } }) {
  const twips = (mm) => Math.round(mm * 56.6929)
  const column = Math.round(((page.landscape ? page.height : page.width) - 2 * page.marginX) / 25.4 * 96)
  const footnotes = {}
  let footnoteCount = 0
  const lists = []
  const runs = (node, rtl) => (node.content || []).map((child) => {
    if (child.type === 'hardBreak') return new docx.TextRun({ break: 1 })
    if (child.type === 'footnote') {
      const text = child.attrs?.text || ''
      footnotes[++footnoteCount] = { children: [new docx.Paragraph({ bidirectional: RTL.test(text), children: [new docx.TextRun({ text, rightToLeft: RTL.test(text) })] })] }
      return new docx.FootnoteReferenceRun(footnoteCount)
    }
    if (child.type !== 'text') return null
    const marks = Object.fromEntries((child.marks || []).map((m) => [m.type, m.attrs || {}]))
    const size = parseFloat(marks.textStyle?.fontSize)
    const family = marks.textStyle?.fontFamily?.split(',')[0].replace(/['"]/g, '')
    const options = {
      text: child.text, rightToLeft: rtl,
      bold: !!marks.bold, italics: !!marks.italic, strike: !!marks.strike,
      underline: marks.underline || marks.link ? {} : undefined,
      highlight: marks.highlight ? highlightName(marks.highlight.color) : undefined,
      font: family || undefined,
      size: size ? Math.round(size * 1.5) : undefined, // px to half-points
      sizeComplexScript: size ? Math.round(size * 1.5) : undefined,
      boldComplexScript: !!marks.bold, italicsComplexScript: !!marks.italic,
    }
    return marks.link?.href
      ? new docx.ExternalHyperlink({ link: marks.link.href, children: [new docx.TextRun(options)] })
      : new docx.TextRun(options)
  }).filter(Boolean)

  const align = (value, rtl) => ({
    center: docx.AlignmentType.CENTER,
    justify: docx.AlignmentType.JUSTIFIED,
    // In a bidirectional paragraph Word reads "start" and "end" logically.
    left: rtl ? docx.AlignmentType.END : docx.AlignmentType.START,
    right: rtl ? docx.AlignmentType.START : docx.AlignmentType.END,
  })[value]

  function paragraph(node, extra = {}) {
    const a = node.attrs || {}
    const rtl = a.dir === 'rtl' || (a.dir !== 'ltr' && RTL.test(textOf(node)))
    const quote = extra.quote || 0
    const indent = (a.indent || 0) * 720 + quote * 720
    return new docx.Paragraph({
      children: runs(node, rtl), bidirectional: rtl, alignment: align(a.textAlign, rtl),
      heading: node.type === 'heading' ? docx.HeadingLevel[`HEADING_${a.level}`] : undefined,
      numbering: extra.numbering,
      indent: indent && !extra.numbering ? { start: indent, end: quote * 720 } : undefined,
      spacing: {
        line: a.lineHeight ? Math.round(parseFloat(a.lineHeight) * 240) : undefined,
        lineRule: a.lineHeight ? docx.LineRuleType.AUTO : undefined,
        after: a.spaceAfter != null ? Math.round(parseFloat(a.spaceAfter) * 240) : undefined,
      },
    })
  }

  function image(node) {
    const id = [...String(node.attrs.src).matchAll(ASSET)][0]?.[1]
    const asset = id && store.getAsset(id)
    if (!asset || asset.mime === 'image/webp' || !fs.existsSync(asset.path)) return []
    const width = Math.round(column * (node.attrs.width || 100) / 100)
    const height = Math.round(width * (asset.height || 1) / (asset.width || 1))
    return [new docx.Paragraph({
      alignment: { left: docx.AlignmentType.START, right: docx.AlignmentType.END }[node.attrs.align] || docx.AlignmentType.CENTER,
      children: [new docx.ImageRun({
        type: { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[asset.mime],
        data: fs.readFileSync(asset.path), transformation: { width, height },
      })],
    })]
  }

  function block(node, ctx = {}) {
    switch (node.type) {
      case 'paragraph':
      case 'heading': return [paragraph(node, ctx)]
      case 'blockquote': return (node.content || []).flatMap((c) => block(c, { ...ctx, quote: (ctx.quote || 0) + 1 }))
      case 'bulletList':
      case 'orderedList': {
        const level = ctx.level ?? 0
        const reference = `list-${lists.length}`
        const ordered = node.type === 'orderedList'
        lists.push({ reference, levels: [...Array(9)].map((_, i) => ({
          level: i, start: ordered ? node.attrs?.start || 1 : 1,
          format: ordered ? docx.LevelFormat.DECIMAL : docx.LevelFormat.BULLET,
          text: ordered ? `%${i + 1}.` : '•', alignment: docx.AlignmentType.START,
          style: { paragraph: { indent: { start: 720 * (i + 1), hanging: 360 } } },
        })) })
        return (node.content || []).flatMap((item) => (item.content || []).flatMap((c, i) =>
          c.type.endsWith('List') ? block(c, { ...ctx, level: level + 1 })
            : [paragraph(c, { ...ctx, numbering: i === 0 ? { reference, level: Math.min(level, 8) } : undefined })]))
      }
      case 'horizontalRule':
        return [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, spacing: { before: 240, after: 240 },
          children: [new docx.TextRun({ text: { line: '———', dots: '• • •' }[node.attrs?.variant] || '⁂' })] })]
      case 'image': return image(node)
      case 'codeBlock': return [paragraph(node, ctx)]
      default: return (node.content || []).flatMap((c) => block(c, ctx))
    }
  }

  const children = [
    new docx.Paragraph({ heading: docx.HeadingLevel.TITLE, alignment: docx.AlignmentType.CENTER, bidirectional: RTL.test(title),
      children: [new docx.TextRun({ text: title, rightToLeft: RTL.test(title) })] }),
    ...(content.content || []).flatMap((n) => block(n)),
  ]
  const file = new docx.Document({
    styles: { default: { document: { run: { font: { ascii: font, hAnsi: font, cs: 'Amiri' }, size: 24, sizeComplexScript: 26 }, paragraph: { spacing: { after: 160, line: 320, lineRule: docx.LineRuleType.AUTO } } } } },
    numbering: { config: lists },
    footnotes,
    sections: [{
      children,
      properties: { page: {
        size: { width: twips(page.width), height: twips(page.height), orientation: page.landscape ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT },
        margin: { top: twips(page.marginY), bottom: twips(page.marginY), left: twips(page.marginX), right: twips(page.marginX) },
      } },
      footers: page.numbers ? { default: new docx.Footer({ children: [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, children: [new docx.TextRun({ children: [docx.PageNumber.CURRENT] })] })] }) } : undefined,
    }],
  })
  return docx.Packer.toBuffer(file)
}

module.exports = { buildHtml, buildDocx }
