// A saved document as a self-contained HTML page (also what PDF is printed from).
const fs = require('node:fs')
const path = require('node:path')
const { ASSET } = require('./shared.cjs')

const FAMILIES = {
  Literata: 'literata', 'EB Garamond': 'eb-garamond', Lora: 'lora', Amiri: 'amiri', Inter: 'inter',
}
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function fontCss(families) {
  const base = path.join(__dirname, '..', '..', 'node_modules', '@fontsource')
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
    if (!asset || !fs.statSync(asset.path, { throwIfNoEntry: false })?.size) throw new Error('An image is missing or unreadable. Nothing was exported.')
    return `data:${asset.mime};base64,${fs.readFileSync(asset.path).toString('base64')}`
  })
  const used = new Set([font, 'Amiri', ...Object.keys(FAMILIES).filter((f) => body.includes(f))])
  const content = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'content.css'), 'utf8')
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

module.exports = { buildHtml }
