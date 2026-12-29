const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { openStore, countText } = require('../electron/store/index.cjs')

const para = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mihbar-'))
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test('content survives closing and reopening the library', () => {
  const root = temp()
  let store = openStore(root)
  const p = store.createProject('Book')
  const d = store.createDocument({ projectId: p.id })
  store.saveDocument(d.id, { title: 'One', content: para('The tide came in. عاد المدّ ليلاً') })
  store.close()
  store = openStore(root)
  const back = store.getDocument(d.id)
  assert.equal(back.title, 'One')
  assert.equal(back.wordCount, 7)
  assert.match(JSON.stringify(back.content), /tide/)
  store.close()
})

test('a partial save leaves other fields alone, and bad content is refused', () => {
  const store = openStore(temp())
  const p = store.createProject()
  const d = store.createDocument({ projectId: p.id })
  store.saveDocument(d.id, { content: para('keep me') })
  store.saveDocument(d.id, { status: 'Final' })
  assert.throws(() => store.saveDocument(d.id, { content: {} }))
  assert.match(JSON.stringify(store.getDocument(d.id).content), /keep me/)
  store.close()
})

test('deleting a section hides its chapters and can be undone', () => {
  const store = openStore(temp())
  const p = store.createProject()
  const s = store.createDocument({ projectId: p.id, kind: 'section' })
  const d = store.createDocument({ projectId: p.id, parentId: s.id })
  const ids = store.deleteDocument(s.id)
  assert.equal(store.listDocuments(p.id).length, 0)
  store.restoreDocuments([d.id])
  assert.equal(store.listDocuments(p.id)[0].parentId, null)
  store.restoreDocuments(ids)
  assert.equal(store.listDocuments(p.id).length, 2)
  store.close()
})

test('ordering, drafts and references', () => {
  const root = temp()
  const store = openStore(root)
  const p = store.createProject()
  const a = store.createDocument({ projectId: p.id, title: 'A' })
  const b = store.createDocument({ projectId: p.id, title: 'B' })
  store.moveDocument(b.id, -1)
  assert.deepEqual(store.listDocuments(p.id).map((d) => d.title), ['B', 'A'])
  assert.equal(store.duplicateDocument(a.id).title, 'A (new draft)')
  const asset = store.importAsset({ projectId: p.id, bytes: png, name: 'x.png', width: 1, height: 1, reference: true })
  assert.ok(fs.existsSync(store.getAsset(asset.id).path))
  store.updateReference(asset.id, { inReference: false })
  assert.equal(store.listReferences(p.id).length, 0)
  assert.ok(fs.existsSync(store.getAsset(asset.id).path), 'file is kept for pages that use it')
  assert.throws(() => store.importAsset({ projectId: p.id, bytes: Buffer.from('<svg/>') }))
  store.close()
})

test('earlier versions are snapshotted and a daily backup is readable', () => {
  const root = temp()
  let time = new Date('2026-01-01T10:00:00Z')
  const store = openStore(root, { now: () => time })
  const p = store.createProject()
  const d = store.createDocument({ projectId: p.id })
  store.saveDocument(d.id, { content: para('first') })
  time = new Date('2026-01-01T10:20:00Z')
  store.saveDocument(d.id, { content: para('second') })
  store.backup()
  store.close()
  const { DatabaseSync } = require('node:sqlite')
  const copy = new DatabaseSync(path.join(root, 'backups', 'library-2026-01-01.sqlite'))
  assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM revisions').get().n, 2)
  copy.close()
})

test('autosave keeps a failed change and newer edits win on retry', async () => {
  const { createSaver } = await import('../src/lib/saver.js')
  const written = []
  let fail = true
  const states = []
  const saver = createSaver({
    delay: 10000, maxWait: 10000, retry: 10000,
    onState: (s) => states.push(s),
    save: async (id, patch) => { if (fail) throw new Error('disk full'); written.push([id, patch]) },
  })
  const log = console.error
  console.error = () => {}
  saver.change('a', { content: () => 'old', title: 'T' })
  assert.equal(await saver.flush(), false)
  console.error = log
  assert.ok(saver.isDirty())
  assert.equal(states.at(-1), 'error')
  saver.change('a', { content: 'new' })
  fail = false
  assert.equal(await saver.flush(), true)
  assert.deepEqual(written, [['a', { content: 'new', title: 'T' }]])
  assert.equal(saver.isDirty(), false)
})

test('word count handles Arabic diacritics and apostrophes', () => {
  assert.equal(countText(para("don't stop — كَتَبَ الوَلَدُ")).words, 4)
})

test('an existing library upgrades without losing anything, and Home reflects it', () => {
  const root = temp()
  let store = openStore(root)
  const p = store.createProject('Old Book')
  const d = store.createDocument({ projectId: p.id, title: 'Kept', content: para('still here') })
  store.close()
  // Rewind the file to the first schema, as an earlier version left it.
  const { DatabaseSync } = require('node:sqlite')
  const raw = new DatabaseSync(path.join(root, 'library.sqlite'))
  raw.exec('ALTER TABLE projects DROP COLUMN cover_asset_id; ALTER TABLE projects DROP COLUMN cover_style; DROP TABLE boards; DROP TABLE snippets; DROP TABLE drafts; ALTER TABLE projects DROP COLUMN sections; ALTER TABLE projects DROP COLUMN character_peek; DROP TABLE relationships; DROP TABLE characters; DROP TABLE shelf; DROP TABLE project_groups; DROP TABLE project_details; PRAGMA user_version=1')
  raw.close()
  store = openStore(root)
  assert.ok(fs.existsSync(path.join(root, 'backups', 'before-upgrade-v1.sqlite')))
  const home = store.home('missing-id')
  assert.equal(home.resume.id, d.id)
  assert.equal(home.resume.excerpt, 'still here')
  assert.equal(home.projects[0].words, 2)
  const cover = store.importAsset({ projectId: p.id, bytes: png, width: 1, height: 1 })
  store.setProjectCover(p.id, cover.id)
  assert.equal(store.home().projects[0].coverId, cover.id)
  store.deleteProject(p.id)
  assert.deepEqual(store.home(d.id), { projects: [], groups: [], resume: null, recent: [] })
  store.close()
})

test('drag and drop ordering, and restoring a section from the trash', () => {
  const store = openStore(temp())
  const p = store.createProject()
  const [a, b, c] = ['A', 'B', 'C'].map((title) => store.createDocument({ projectId: p.id, title }))
  const titles = () => store.listDocuments(p.id).filter((d) => !d.parentId && d.kind === 'document').map((d) => d.title).join('')
  store.placeDocument(a.id, c.id)
  assert.equal(titles(), 'BCA')
  store.placeDocument(a.id, b.id)
  assert.equal(titles(), 'ABC')
  store.placeDocument(a.id, null)
  assert.equal(titles(), 'BCA')
  const s = store.createDocument({ projectId: p.id, kind: 'section' })
  store.placeDocument(b.id, s.id)
  assert.equal(store.getDocument(b.id).parentId, s.id)
  store.deleteDocument(s.id)
  assert.deepEqual(store.trash().documents.map((d) => [d.id, d.pagesInside]), [[s.id, 1]])
  store.restoreFromTrash(s.id)
  assert.equal(store.getDocument(b.id).parentId, s.id)
  assert.equal(store.trash().documents.length, 0)
  assert.equal(c.kind, 'document')
  store.close()
})

test('search spans projects, folds Arabic spelling, and reports which occurrence', () => {
  const store = openStore(temp())
  const a = store.createProject('First'), b = store.createProject('Second')
  store.createDocument({ projectId: a.id, content: para('The Harbour, the harbour.') })
  store.createDocument({ projectId: b.id, content: { type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'ذَهَبَ أَحْمَدُ', marks: [{ type: 'comment', attrs: { id: 'n1', note: 'remember the lantern' } }] },
    { type: 'footnote', attrs: { text: 'a lantern footnote' } },
  ] }] } })
  const harbour = store.search('harbour')[0].hits
  assert.deepEqual(harbour.map((h) => [h.match, h.nth]), [['Harbour', 0], ['harbour', 0]])
  assert.equal(store.search('احمد')[0].hits[0].match, 'أَحْمَد')
  assert.deepEqual(store.search('lantern')[0].hits.map((h) => h.kind), ['footnote', 'note'])
  assert.equal(store.search('a').length, 0)
  store.close()
})

test('canvas boards and text references are kept, and a board can be recovered', () => {
  const root = temp()
  let store = openStore(root)
  const p = store.createProject()
  const d = store.createDocument({ projectId: p.id, title: 'Source' })
  const b = store.createBoard(p.id, 'Map')
  store.saveBoard(b.id, { data: { nodes: [{ id: '1' }], edges: [] } })
  assert.throws(() => store.saveBoard(b.id, { data: {} }))
  store.addSnippet({ projectId: p.id, documentId: d.id, text: ' a passage ' })
  store.close()
  store = openStore(root)
  assert.equal(store.getBoard(b.id).data.nodes.length, 1)
  assert.deepEqual(store.listSnippets(p.id).map((s) => [s.text, s.title]), [['a passage', 'Source']])
  store.deleteBoard(b.id)
  assert.equal(store.listBoards(p.id).length, 0)
  assert.equal(store.trash().boards[0].title, 'Map')
  store.restoreBoard(b.id)
  assert.equal(store.listBoards(p.id).length, 1)
  store.close()
})

test('every method the interface may call exists in the store', () => {
  const store = openStore(fs.mkdtempSync(path.join(os.tmpdir(), 'methods-')))
  const { METHODS } = require('../electron/store/methods.cjs')
  assert.deepStrictEqual(METHODS.filter((name) => typeof store[name] !== 'function'), [])
  store.close()
})

test('a PDF is kept for the canvas, other files are refused, and purge removes it', () => {
  const root = temp()
  const store = openStore(root)
  const p = store.createProject('Book')
  assert.throws(() => store.importPdf({ projectId: p.id, bytes: Buffer.from('MZ program'), name: 'x.pdf' }), /not a PDF/)
  const pdf = store.importPdf({ projectId: p.id, bytes: Buffer.from('%PDF-1.4\n%%EOF'), name: 'source.pdf' })
  const file = store.getAsset(pdf.id)
  assert.equal(file.mime, 'application/pdf')
  assert.ok(fs.existsSync(file.path))
  assert.equal(store.listReferences(p.id).length, 0)
  store.deleteProject(p.id)
  store.purgeProject(p.id)
  assert.ok(!fs.existsSync(file.path))
  store.close()
})

test('in-page search ignores vowel marks and letter variants and keeps marks with their letter', async () => {
  const { ranges } = await import('../src/lib/find.js')
  const text = 'إلى المَدِينَةِ، ثم الى المدينه. The City'
  assert.deepEqual(ranges(text, 'المدينة').map(([a, b]) => text.slice(a, b)), ['المَدِينَةِ', 'المدينه'])
  assert.equal(ranges(text, 'الي').length, 2)
  assert.equal(ranges(text, 'city').length, 1)
  assert.equal(ranges(text, '').length, 0)
  assert.equal(ranges(text, 'ً').length, 0)
})

test('only web addresses can be handed to the system', () => {
  const { webUrl } = require('../electron/open.cjs')
  assert.equal(webUrl('https://example.com/a'), 'https://example.com/a')
  for (const bad of ['file:///C:/Windows/notepad.exe', 'javascript:alert(1)', 'ms-settings:', 'C:\\run.bat', '']) assert.throws(() => webUrl(bad))
})

test('drafts preserve formatting, survive deletion of the source and stay inside their project', () => {
  const root = temp()
  let store = openStore(root)
  const projectId = store.createProject('First').id
  const other = store.createProject('Second').id
  const documentId = store.createDocument({ projectId, title: 'Intro' }).id
  const text = ' نص '
  const fragment = { content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }
  const passage = { projectId, documentId, text, fragment }
  assert.throws(() => store.addDraft({ ...passage, projectId: other }))
  store.addDraft(passage)
  store.deleteDocument(documentId)
  store.purgeDocument(documentId)
  store.close()
  store = openStore(root)
  const [draft] = store.listDrafts(projectId)
  assert.deepStrictEqual(draft, { id: draft.id, title: 'Intro', text, fragment })
  assert.deepStrictEqual(store.listDrafts(other), [])
  store.removeDraft(other, draft.id)
  assert.strictEqual(store.listDrafts(projectId).length, 1)
  store.removeDraft(projectId, draft.id)
  assert.deepStrictEqual(store.listDrafts(projectId), [])
  store.close()
})

test('upgrading a v5 library keeps pages and creates a pre-draft backup', () => {
  const { DatabaseSync } = require('node:sqlite')
  const root = temp()
  let store = openStore(root)
  const projectId = store.createProject('Existing').id
  const page = store.createDocument({ projectId, content: para('Original') })
  store.close()
  const db = new DatabaseSync(path.join(root, 'library.sqlite'))
  db.exec('DROP TABLE drafts; DROP TABLE shelf; DROP TABLE project_groups; DROP TABLE project_details; PRAGMA user_version=5')
  db.close()
  store = openStore(root)
  assert.deepStrictEqual(store.getDocument(page.id).content, para('Original'))
  assert.deepStrictEqual(store.listDrafts(projectId), [])
  const before = new DatabaseSync(path.join(root, 'backups', 'before-upgrade-v5.sqlite'), { readOnly: true })
  assert.strictEqual(before.prepare('PRAGMA user_version').get().user_version, 5)
  assert.strictEqual(before.prepare('SELECT title FROM projects WHERE id=?').get(projectId).title, 'Existing')
  before.close()
  store.close()
})

test('group edits are atomic and do not change pins, open dates or manuscript timestamps', () => {
  const root = temp()
  let store = openStore(root)
  const a = store.createProject('A').id
  const b = store.createProject('B').id
  const original = store.home().projects.find(p => p.id === a).updatedAt
  store.pinProject(a, true)
  store.markOpened(a)
  const one = store.saveGroup(null, 'A group', [a, b])
  const two = store.saveGroup(null, 'B group', [b])
  assert.throws(() => store.saveGroup(one, 'Changed', [b, 'missing']))
  assert.throws(() => store.saveGroup(null, 'a group', []))
  store.close()
  store = openStore(root)
  const find = id => store.home().projects.find(p => p.id === id)
  assert.strictEqual(find(a).groupId, one)
  assert.strictEqual(find(b).groupId, two)
  assert.strictEqual(store.home().groups.find(g => g.id === one).name, 'A group')
  store.saveGroup(one, 'Renamed', [b])
  assert.strictEqual(find(a).groupId, null)
  store.groupProject(a, one)
  store.deleteGroup(one)
  assert.strictEqual(find(a).groupId, null)
  assert.strictEqual(find(b).groupId, null)
  assert.strictEqual(find(a).pinned, 1)
  assert.ok(find(a).openedAt)
  assert.strictEqual(find(a).updatedAt, original)
  store.pinProject(a, false)
  assert.strictEqual(find(a).pinned, 0)
  store.close()
})

test('saving a book creates one chapter atomically, editing details leaves the manuscript intact', () => {
  const root = temp()
  let store = openStore(root)
  const data = { title: ' النجوم ', bookType: 'Novel', genres: ['Fantasy', 'Mystery', 'Fantasy'], chapter: 'الفصل الأول' }
  assert.throws(() => store.saveProjectDetails({ ...data, title: '  ' }))
  assert.throws(() => store.saveProjectDetails({ ...data, groupId: 'missing' }))
  assert.equal(store.home().projects.length, 0)
  const groupId = store.saveGroup(null, 'Books', [])
  const id = store.saveProjectDetails({ ...data, groupId })
  const docs = store.listDocuments(id)
  assert.equal(docs.length, 1)
  assert.equal(docs[0].title, data.chapter)
  store.close()
  store = openStore(root)
  const [book] = store.home().projects
  assert.equal(book.groupId, groupId)
  assert.equal(book.title, 'النجوم')
  assert.equal(book.bookType, 'Novel')
  assert.deepStrictEqual(book.genres, ['Fantasy', 'Mystery'])
  store.saveProjectDetails({ ...data, id, genres: ['خيال علمي'], bookType: 'Memoir' })
  assert.deepStrictEqual(store.listDocuments(id), docs)
  assert.deepStrictEqual(store.home().projects[0].genres, ['خيال علمي'])
  const old = store.createProject('Old').id
  assert.deepStrictEqual(store.home().projects.find(p => p.id === old).genres, [])
  store.saveProjectDetails({ ...data, id: old })
  assert.strictEqual(store.listDocuments(old).length, 0)
  store.close()
})
