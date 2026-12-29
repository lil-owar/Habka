const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { unzipSync, strFromU8 } = require('fflate')
const { buildDocx, buildHtml } = require('../electron/export/index.cjs')

const text = (t, ...marks) => ({ type: 'text', text: t, marks: marks.map((type) => ({ type })) })
const p = (t, attrs) => ({ type: 'paragraph', attrs, content: [text(t)] })
const content = { type: 'doc', content: [
  { type: 'heading', attrs: { level: 2 }, content: [text('A heading')] },
  { type: 'paragraph', attrs: { textAlign: 'center', indent: 2, lineHeight: '2' }, content: [text('bold', 'bold'), text(' italic', 'italic'), text(' struck', 'strike'), text(' under', 'underline')] },
  { type: 'bulletList', content: [{ type: 'listItem', content: [p('first'), { type: 'orderedList', content: [{ type: 'listItem', content: [p('nested')] }] }] }] },
  { type: 'blockquote', content: [p('quoted')] },
  { type: 'horizontalRule', attrs: { variant: 'dots' } },
  p('مرحباً بالعالم'),
] }
const store = { getAsset: () => null }

test('rich formatting reaches the Word file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docx-'))
  const file = path.join(dir, 'a.docx')
  fs.writeFileSync(file, await buildDocx({ title: 'T', content, font: 'Literata', store }))
  const xml = strFromU8(unzipSync(fs.readFileSync(file))['word/document.xml'])
  for (const piece of ['Heading2', '<w:b/>', '<w:i/>', '<w:strike/>', '<w:u ', '<w:numPr>', 'nested', 'quoted', '• • •', '<w:bidi/>', 'w:val="center"']) {
    assert.ok(xml.includes(piece), piece)
  }
})

test('HTML export escapes the title and stands alone', () => {
  const html = buildHtml({ title: '<b>x</b>', bodyHtml: '<p>y</p>', font: 'Lora', paragraphStyle: 'spaced', store })
  assert.ok(html.includes('&lt;b&gt;x'))
  assert.ok(html.includes('data:font/woff2'))
  assert.ok(!html.includes('mihbar-asset://'))
})

test('footnotes are exported, private notes are not, page setup reaches Word', async () => {
  const html = buildHtml({ title: 't', font: 'Lora', store,
    bodyHtml: '<p><span data-comment="1" data-note="SECRET > x">words</span><sup data-footnote="see &quot;this&quot; <b>"></sup></p>' })
  assert.ok(!html.includes('SECRET'))
  assert.ok(html.includes('see &quot;this&quot; &lt;b&gt;'))
  assert.ok(html.includes('class="footnotes"'))
  const doc = { type: 'doc', content: [{ type: 'paragraph', attrs: { dir: 'rtl' }, content: [
    { type: 'text', text: 'word', marks: [{ type: 'highlight' }, { type: 'comment', attrs: { id: '1', note: 'SECRET' } }] },
    { type: 'footnote', attrs: { text: 'the source' } } ] }] }
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'docx-')), 'b.docx')
  fs.writeFileSync(file, await buildDocx({ title: 'T', content: doc, font: 'Lora', store, page: { width: 148, height: 210, marginX: 15, marginY: 20, numbers: true } }))
  const parts = unzipSync(fs.readFileSync(file))
  const read = (part) => strFromU8(parts[part])
  const xml = read('word/document.xml')
  for (const piece of ['w:footnoteReference', 'w:highlight', '<w:bidi/>', 'w:w="8391"']) assert.ok(xml.includes(piece), piece)
  assert.ok(read('word/footnotes.xml').includes('the source'))
  assert.ok(!xml.includes('SECRET'))
  assert.ok(Object.keys(parts).some(name => name.includes('footer')))
})
