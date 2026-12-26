const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const src = path.join(__dirname, '..', 'src')
const sources = fs.readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => fs.readFileSync(path.join(src, f), 'utf8'))

test('every phrase the interface asks for has an Arabic wording', async () => {
  const { AR } = await import('../src/lib/ar.js')
  const missing = new Set()
  for (const code of sources) {
    for (const [, quote, text] of code.matchAll(/(?<![\w.])t\((['"])((?:\\.|(?!\1).)*)\1/g)) {
      const phrase = text.replace(/\\(.)/g, '$1')
      if (!(phrase in AR)) missing.add(phrase)
    }
  }
  assert.deepEqual([...missing], [])
})

test('Arabic wordings keep the same placeholders as the English', async () => {
  const { AR } = await import('../src/lib/ar.js')
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join()
  for (const [english, arabic] of Object.entries(AR)) assert.equal(holes(arabic), holes(english), english)
})

test('the version being released has patch notes in both languages', async () => {
  const { CHANGELOG } = await import('../src/lib/changelog.js')
  const { version } = require('../package.json')
  assert.ok(CHANGELOG.some((p) => p.version === version), `Add patch notes for ${version} in src/lib/changelog.js`)
  assert.ok(CHANGELOG.slice(1).every((p) => p.version), 'Only the newest entry may be unpublished')
  for (const p of CHANGELOG) assert.ok(p.en.length && p.en.length === p.ar.length)
})
