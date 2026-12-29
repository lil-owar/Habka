// A saved document as a Word file.
const fs = require('node:fs')
const docx = require('docx')
const { ASSET } = require('./shared.cjs')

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
    if (!asset || asset.mime === 'image/webp' || !fs.statSync(asset.path, { throwIfNoEntry: false })?.size) throw new Error('An image is missing or unreadable. Nothing was exported.')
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

module.exports = { buildDocx }
