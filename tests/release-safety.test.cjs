const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { openStore } = require('../electron/store/index.cjs')
const { inspectBackup, restoreLibrary } = require('../electron/store/full-backup.cjs')
const { assetPath } = require('../electron/store/paths.cjs')
const { buildHtml, buildDocx } = require('../electron/export/index.cjs')
const { trustedSender } = require('../electron/trusted-ipc.cjs')
const { createSearch } = require('../electron/search.cjs')

function fixture(t) {
  let time = Date.now()
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'habka-check-'))
  const root = path.join(parent, 'library')
  const store = openStore(root, { now: () => new Date(time) })
  const projectId = store.createProject('كتاب').id
  const add = () => store.importAsset({ projectId, bytes: Buffer.from('GIF89a123456789') }).id
  t.after(() => {
    store.close()
    fs.rmSync(parent, { recursive: true, force: true })
  })
  return { store, parent, root, projectId, add, advance() { time += 2 * 86400000 } }
}

test('a delayed acknowledgement cannot undo more recent typing', async () => {
  const { createSaver } = await import('../src/lib/saver.js')
  const seen = []
  const saver = createSaver({
    async save(id, patch) {
      if (patch.title === 'A') saver.change(id, { title: 'AB' })
      return patch
    },
    onSaved: row => seen.push(row.title),
  })
  saver.change('page', { title: 'A' })
  await saver.flush()
  await saver.flush()
  assert.deepEqual(seen, ['AB', 'AB'])
})

test('two libraries sharing a destination each keep their own five newest backups', t => {
  const a = fixture(t)
  const b = fixture(t)
  const make = f => { f.advance(); return f.store.createFullBackup(a.parent, { auto: true }).path }
  const first = make(a)
  assert.equal(b.store.lastAutoBackup(a.parent), 0)
  const paths = Array.from({ length: 6 }, () => make(b))
  assert.ok(fs.existsSync(first))
  for (let i = 0; i < 5; i++) make(a)
  assert.ok(!fs.existsSync(first))
  assert.equal(paths.filter(p => fs.existsSync(p)).length, 5)
  assert.equal(fs.readdirSync(a.parent).filter(n => n.startsWith('Habka auto')).length, 10)
})

test('reject damaged pictures even when the file size is unchanged', t => {
  const { store, parent, add } = fixture(t)
  add()
  const backup = store.createFullBackup(parent)
  assert.equal(inspectBackup(backup.path).verified, true)
  const file = assetPath(backup.path, Object.keys(backup.attachments)[0])
  fs.writeFileSync(file, Buffer.from('GIF89a123456780'))
  assert.throws(() => inspectBackup(backup.path), /damaged/)
  fs.truncateSync(file, 6)
  assert.throws(() => inspectBackup(backup.path), /damaged/)
  assert.throws(() => assetPath(parent, '../elsewhere.png'))
})

test('legacy restore reports lack of checksums and pauses automatic trash deletion', t => {
  const { store, parent, root, add } = fixture(t)
  add()
  const backup = store.createFullBackup(parent)
  fs.writeFileSync(path.join(backup.path, 'nibras-backup.json'), JSON.stringify({ app: 'Nibras', createdAt: backup.createdAt }))
  assert.equal(inspectBackup(backup.path).verified, false)
  store.close()
  const ui = path.join(root, 'ui.json')
  fs.writeFileSync(ui, JSON.stringify({ trashDays: 7, language: 'ar' }))
  restoreLibrary(root, backup.path)
  assert.deepEqual(JSON.parse(fs.readFileSync(ui)), { trashDays: 0, language: 'ar' })
})

test('cleanup respects snapshots, cross-project use, new files and changes after review', t => {
  const { store, add, advance, projectId } = fixture(t)
  const cover = add(), shared = add(), keep = add(), old = add()
  store.setProjectCover(projectId, cover)
  store.backup()
  store.setProjectCover(projectId, null)
  store.createDocument({ projectId: store.createProject('Second').id, title: 'Photo',
    content: { type: 'doc', content: [{ type: 'image', attrs: { src: 'mihbar-asset://a/' + shared } }] } })
  advance()
  add()
  const files = store.unusedAssets()
  assert.deepEqual(files.map(f => f.id).sort(), [old, keep].sort())
  store.setProjectCover(projectId, keep)
  assert.equal(store.cleanUnused(files), 1)
  assert.equal(store.getAsset(old), null)
  for (const id of [keep, shared, cover]) assert.ok(fs.existsSync(store.getAsset(id).path))
})

test('HTML, PDF source and Word stop on missing pictures', () => {
  const store = { getAsset: () => null }
  const src = 'mihbar-asset://a/aaaabbbb-cccc-dddd-eeee-ffffffffffff'
  const content = { type: 'doc', content: [{ type: 'image', attrs: { src } }] }
  assert.throws(() => buildHtml({ title: 'A', store, bodyHtml: '<img src="' + src + '">' }), /missing/)
  assert.throws(() => buildDocx({ title: 'A', store, content }), /missing/)
})

test('only the main application frame can send IPC', () => {
  const frame = { url: pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href }
  const sender = { mainFrame: frame }
  const win = { webContents: sender, isDestroyed: () => false }
  assert.ok(trustedSender({ sender, senderFrame: frame }, win))
  assert.ok(!trustedSender({ sender, senderFrame: { ...frame } }, win))
  assert.ok(!trustedSender({ sender: {}, senderFrame: frame }, win))
  frame.url = 'https://example.org/'
  assert.ok(!trustedSender({ sender, senderFrame: frame }, win))
})

test('background search can show more than fifty pages and cancel stale requests', async t => {
  const { root, store, projectId } = fixture(t)
  for (let i = 0; i < 55; i++) store.createDocument({ projectId, title: 'كتاب ' + i })
  const search = createSearch(root)
  const stale = search('كتاب', 10)
  const latest = search('كتاب', 101)
  assert.deepEqual(await stale, [])
  assert.equal((await latest).length, 55)
  assert.equal((await search('كتاب', 51)).length, 51)
})
