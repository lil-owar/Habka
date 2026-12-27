// Permanent deletion, earlier versions, and full backups.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { openStore } = require('../electron/store/index.cjs')
const { inspectBackup, restoreLibrary, lastAutoBackup } = require('../electron/store/full-backup.cjs')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'safety-'))
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const body = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const picture = (id) => ({ type: 'doc', content: [{ type: 'image', attrs: { src: `mihbar-asset://a/${id}` } }] })

function setup() {
  const root = path.join(temp(), 'library')
  let time = Date.parse('2026-01-01T00:00:00Z')
  const store = openStore(root, { now: () => new Date(time) })
  return { root, store, wait: (days) => { time += days * 86400000 } }
}

test('nothing outside the Trash can be removed for good', () => {
  const { store } = setup()
  const p = store.createProject('P').id
  const d = store.createDocument({ projectId: p }).id
  const b = store.createBoard(p).id
  assert.strictEqual(store.purgeProject(p) + store.purgeDocument(d) + store.purgeBoard(b) + store.emptyTrash(), 0)
  assert.strictEqual(store.listDocuments(p).length, 1)
  assert.strictEqual(store.getBoard(b).id, b)
})

test('old items leave the Trash only after the chosen number of days', () => {
  const { store, wait } = setup()
  const p = store.createProject('P').id
  const section = store.createDocument({ projectId: p, kind: 'section' }).id
  const inside = store.createDocument({ projectId: p, parentId: section }).id
  const kept = store.createDocument({ projectId: p }).id
  store.addSnippet({ projectId: p, documentId: inside, text: 'a line' })
  store.saveDocument(inside, { content: body('x') })
  store.deleteDocument(section)
  wait(10)
  for (const days of [0, undefined, -1, '7', 30]) assert.strictEqual(store.purgeExpired(days), 0)
  assert.strictEqual(store.countExpired(7), 2)
  assert.strictEqual(store.purgeExpired(7), 2)
  assert.deepStrictEqual(store.listDocuments(p).map((d) => d.id), [kept])
  assert.strictEqual(store.trash().documents.length, 0)
  assert.strictEqual(store.listSnippets(p)[0].text, 'a line') // kept references survive their page
})

test('a page deleted earlier survives when its section is removed for good', () => {
  const { store, wait } = setup()
  const p = store.createProject('P').id
  const section = store.createDocument({ projectId: p, kind: 'section' }).id
  const early = store.createDocument({ projectId: p, parentId: section }).id
  store.deleteDocument(early)
  wait(1)
  store.deleteDocument(section)
  store.purgeDocument(section)
  assert.deepStrictEqual(store.trash().documents.map((d) => d.id), [early])
  store.restoreFromTrash(early)
  assert.strictEqual(store.listDocuments(p)[0].parentId, null)
})

test('removing a project keeps pictures another project still shows', () => {
  const { store } = setup()
  const a = store.createProject('A').id, b = store.createProject('B').id
  const add = () => store.importAsset({ projectId: a, bytes: png, width: 1, height: 1 }).id
  const shared = add(), own = add()
  store.createDocument({ projectId: b, content: picture(shared) })
  store.createDocument({ projectId: a, content: picture(own) })
  const ownFile = store.getAsset(own).path
  store.deleteProject(a)
  assert.strictEqual(store.purgeProject(a), 1)
  assert.ok(fs.existsSync(store.getAsset(shared).path))
  assert.strictEqual(store.getAsset(own), null)
  assert.ok(!fs.existsSync(ownFile))
  assert.deepStrictEqual(store.listProjects().map((p) => p.id), [b])
})

test('an earlier version can be restored, and the replaced page is kept', () => {
  const { store, wait } = setup()
  const d = store.createDocument({ projectId: store.createProject('P').id, title: 'T' }).id
  store.saveDocument(d, { content: body('first words') })
  wait(1)
  store.saveDocument(d, { content: body('second words') })
  const version = store.listRevisions(d).find((r) => r.preview === 'first words')
  assert.strictEqual(store.restoreRevision(d, version.id).wordCount, 2)
  assert.deepStrictEqual(store.getDocument(d).content, body('first words'))
  assert.strictEqual(store.listRevisions(d)[0].preview, 'second words')
  assert.throws(() => store.restoreRevision(store.createDocument({ projectId: store.listProjects()[0].id }).id, version.id))
})

test('a full backup brings back the writing and the pictures', () => {
  const { root, store } = setup()
  const p = store.createProject('P').id
  const image = store.importAsset({ projectId: p, bytes: png, width: 1, height: 1 }).id
  const d = store.createDocument({ projectId: p, content: body('precious') }).id
  const disk = temp()
  const made = store.createFullBackup(disk)
  assert.strictEqual(inspectBackup(made.path).pages, 1)
  store.saveDocument(d, { content: body('ruined') })
  fs.rmSync(store.getAsset(image).path)
  store.close()
  store.close() // the app closes it again while quitting
  const kept = restoreLibrary(root, made.path)
  const restored = openStore(root)
  assert.deepStrictEqual(restored.getDocument(d).content, body('precious'))
  assert.ok(fs.existsSync(restored.getAsset(image).path))
  restored.close()
  const previous = openStore(kept) // the replaced library is still whole
  assert.deepStrictEqual(previous.getDocument(d).content, body('ruined'))
  previous.close()
  assert.ok(fs.existsSync(path.join(made.path, 'library.sqlite')))
})

test('bad folders are refused and the library is left alone', () => {
  const { root, store } = setup()
  assert.throws(() => store.createFullBackup(root), /outside/)
  assert.throws(() => store.createFullBackup(path.join(root, 'nowhere')))
  assert.throws(() => store.createFullBackup(path.join(os.tmpdir(), 'missing-folder-x')), /not available/)
  const broken = store.createFullBackup(temp()).path
  fs.writeFileSync(path.join(broken, 'library.sqlite'), 'not a database')
  store.close()
  assert.throws(() => restoreLibrary(root, broken))
  assert.throws(() => restoreLibrary(root, temp()), /not a Habka backup/)
  assert.ok(fs.existsSync(path.join(root, 'library.sqlite')))
})

test('only the newest automatic backups are kept, and nothing else is touched', () => {
  const { store, wait } = setup()
  const disk = temp()
  fs.mkdirSync(path.join(disk, 'my photos'))
  const manual = store.createFullBackup(disk).path
  for (let i = 0; i < 8; i++) { wait(1); store.createFullBackup(disk, { auto: true }) }
  const names = fs.readdirSync(disk)
  assert.strictEqual(names.filter((n) => n.includes('auto')).length, 5)
  assert.ok(names.includes('my photos') && fs.existsSync(manual))
  assert.strictEqual(lastAutoBackup(disk), Date.parse('2026-01-09T00:00:00Z'))
})

test('missing or empty attachments block restore before the live library is moved', () => {
  const { store, root } = setup()
  const projectId = store.createProject('P').id
  const id = store.importAsset({ projectId, bytes: png, width: 1, height: 1 }).id
  const backup = store.createFullBackup(temp()).path
  const original = store.getAsset(id).path
  const copy = path.join(backup, path.relative(root, original))
  fs.writeFileSync(copy, '')
  assert.throws(() => inspectBackup(backup), /attachment/)
  fs.unlinkSync(copy)
  assert.throws(() => restoreLibrary(root, backup), /attachment/)
  assert.deepStrictEqual(fs.readFileSync(original), png)
  store.close()
})

test('a flush cannot authorize closing when new typing arrived during a write', async () => {
  const { createSaver } = await import('../src/lib/saver.js')
  const writes = []
  const saver = createSaver({
    save: async (id, patch) => {
      writes.push(patch.title)
      if (writes.length === 1) saver.change(id, { title: 'second' })
    },
  })
  saver.change('page', { title: 'first' })
  assert.strictEqual(await saver.flush(), false)
  assert.strictEqual(await saver.flush(), true)
  assert.deepStrictEqual(writes, ['first', 'second'])
})

test('same-second automatic copies retain the latest five even after suffix 10', () => {
  const { store } = setup()
  const folder = temp()
  const copies = Array.from({ length: 13 }, () => store.createFullBackup(folder, { auto: true }).path)
  assert.deepStrictEqual(copies.filter(file => fs.existsSync(file)), copies.slice(-5))
  assert.strictEqual(lastAutoBackup(folder), Date.parse('2026-01-01T00:00:00Z'))
  store.close()
})
