// Optional sections, characters and their relationships.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { openStore } = require('../electron/store/index.cjs')
const { MIGRATIONS } = require('../electron/store/migrations.cjs')
const { restoreLibrary } = require('../electron/store/full-backup.cjs')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'people-'))
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const sections = (store, id) => store.listProjects().find((p) => p.id === id).sections

function cast(store) {
  const p = store.createProject('Novel').id
  const a = store.createCharacter(p, 'ليلى').id
  const b = store.createCharacter(p, 'Omar').id
  const r = store.createRelationship({ fromId: a, toId: b, type: 'Family', description: 'أخوها', directed: true }).id
  return { p, a, b, r }
}

test('a new project has only the manuscript until a section is added or used', () => {
  const store = openStore(temp())
  const p = store.createProject('P').id
  store.createDocument({ projectId: p })
  assert.deepStrictEqual(sections(store, p), [])
  store.addSection(p, 'characters')
  store.addSection(p, 'characters')
  store.createDocument({ projectId: p, area: 'notes' })
  store.createBoard(p)
  assert.deepStrictEqual(sections(store, p), ['notes', 'canvas', 'characters'])
  assert.throws(() => store.removeSection(p, 'manuscript'))
})

test('a profile and its relationships are still there after reopening', () => {
  const root = temp()
  let store = openStore(root)
  const { p, a, b } = cast(store)
  const photo = store.importAsset({ projectId: p, bytes: png, name: 'l.png', width: 1, height: 1 }).id
  store.saveCharacter(a, { alias: 'لولو', tags: ['Main', 'Main', ' '], portraitId: photo, fields: { secrets: 'سر', bogus: 'x' } })
  store.saveCharacter(a, { fields: { goals: 'السفر' } })
  const before = store.listCharacters(p).characters[0].updatedAt
  store.saveCharacter(a, { x: 10, y: 20 })
  store.moveCharacter(b, -1)
  store.setCharacterPeek(p, true)
  store.close()
  store = openStore(root)
  const { characters, relationships } = store.listCharacters(p)
  assert.deepStrictEqual(characters.map((c) => c.name), ['Omar', 'ليلى'])
  assert.deepStrictEqual(characters[1].fields, { secrets: 'سر', goals: 'السفر' })
  assert.deepStrictEqual(characters[1].tags, ['Main'])
  assert.deepStrictEqual([characters[1].portraitId, characters[1].x, characters[1].updatedAt], [photo, 10, before])
  assert.strictEqual(relationships[0].directed, true)
  assert.strictEqual(store.listProjects()[0].characterPeek, true)
  assert.throws(() => store.createRelationship({ fromId: a, toId: a, type: 'Love' }))
  const other = store.createProject('Other').id
  assert.throws(() => store.createRelationship({ fromId: a, toId: store.createCharacter(other).id, type: 'Love' }))
})

test('removing a section moves what is in it to the Trash, and restoring brings it back', () => {
  const store = openStore(temp())
  const { p, a, b } = cast(store)
  const note = store.createDocument({ projectId: p, area: 'notes' }).id
  const chapter = store.createDocument({ projectId: p }).id
  const board = store.createBoard(p).id
  assert.strictEqual(store.sectionContents(p, 'characters'), 2)
  assert.strictEqual(store.removeSection(p, 'characters'), 2)
  assert.strictEqual(store.removeSection(p, 'notes'), 1)
  assert.strictEqual(store.removeSection(p, 'canvas'), 1)
  assert.deepStrictEqual(sections(store, p), [])
  assert.deepStrictEqual(store.listDocuments(p).map((d) => d.id), [chapter])
  assert.strictEqual(store.listCharacters(p).relationships.length, 0)
  assert.strictEqual(store.trash().characters.length, 2)
  assert.strictEqual(store.search('ليلى').length, 0)
  store.restoreCharacter(a)
  store.restoreCharacter(b)
  store.restoreFromTrash(note)
  store.restoreBoard(board)
  assert.deepStrictEqual(sections(store, p), ['notes', 'canvas', 'characters'])
  assert.strictEqual(store.listCharacters(p).relationships.length, 1)
})

test('search finds characters and says what each result is', () => {
  const store = openStore(temp())
  const { p, a } = cast(store)
  store.saveCharacter(a, { fields: { background: 'وُلدت في الإسكندرية' } })
  store.createDocument({ projectId: p, area: 'research', title: 'الإسكندرية قديمًا' })
  assert.deepStrictEqual(store.search('الاسكندريه').map((r) => r.kind), ['research', 'character'])
})

test('deleting for good and deleting a project leave nothing dangling', () => {
  const store = openStore(temp())
  const { p, a, b } = cast(store)
  assert.strictEqual(store.purgeCharacter(a), 0)
  store.deleteCharacter(a)
  assert.strictEqual(store.purgeCharacter(a), 1)
  assert.deepStrictEqual(store.listCharacters(p).characters.map((c) => c.id), [b])
  store.deleteProject(p)
  store.restoreProject(p)
  assert.strictEqual(store.listCharacters(p).characters.length, 1)
  store.deleteProject(p)
  assert.strictEqual(store.purgeProject(p), 1)
})

test('a full backup carries characters', () => {
  const root = path.join(temp(), 'library')
  const store = openStore(root)
  const { p } = cast(store)
  const made = store.createFullBackup(temp())
  store.close()
  const elsewhere = path.join(temp(), 'library')
  openStore(elsewhere).close()
  restoreLibrary(elsewhere, made.path)
  const restored = openStore(elsewhere)
  assert.strictEqual(restored.listCharacters(p).relationships.length, 1)
  assert.deepStrictEqual(restored.listProjects()[0].sections, ['characters'])
})

test('an older library keeps every section it had and loses nothing', () => {
  const root = temp()
  const db = new DatabaseSync(path.join(root, 'library.sqlite'))
  for (const sql of MIGRATIONS.slice(0, 4)) db.exec(sql)
  db.exec(`PRAGMA user_version=4;
    INSERT INTO projects (id, title, created_at, updated_at) VALUES ('old','Old','2026-01-01','2026-01-01')`)
  db.close()
  const store = openStore(root)
  assert.deepStrictEqual(sections(store, 'old'), ['notes', 'research', 'canvas'])
  assert.deepStrictEqual(store.listCharacters('old'), { characters: [], relationships: [] })
  assert.deepStrictEqual(sections(store, store.createProject('New').id), [])
})
