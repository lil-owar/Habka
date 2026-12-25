// The only module that touches the database and the image files.
// It has no Electron dependency, so it can be tested with plain Node
// (and reused later by another application).
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

const MIGRATIONS = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE TABLE documents (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     parent_id TEXT REFERENCES documents(id),
     kind TEXT NOT NULL CHECK (kind IN ('document','section')),
     area TEXT NOT NULL CHECK (area IN ('manuscript','notes','research')),
     title TEXT NOT NULL, doc_type TEXT NOT NULL, status TEXT NOT NULL,
     content TEXT NOT NULL, word_count INTEGER NOT NULL DEFAULT 0,
     char_count INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL,
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE INDEX documents_project ON documents(project_id);
   CREATE TABLE revisions (
     id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
     title TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE INDEX revisions_document ON revisions(document_id, created_at);
   CREATE TABLE assets (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     file TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL,
     width INTEGER NOT NULL, height INTEGER NOT NULL,
     in_reference INTEGER NOT NULL DEFAULT 0, caption TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL);
   -- Reserved for the personal-library integration: a link from anything here
   -- to anything in another app, with a local snapshot so it survives offline.
   CREATE TABLE external_links (
     id TEXT PRIMARY KEY, source_type TEXT NOT NULL, source_id TEXT NOT NULL,
     target_app TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL,
     snapshot TEXT, created_at TEXT NOT NULL);`,
  // 2: optional cover image for the library shelf.
  `ALTER TABLE projects ADD COLUMN cover_asset_id TEXT;`,
  // 3: canvas boards, and passages kept as references.
  `CREATE TABLE boards (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), title TEXT NOT NULL,
     data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE TABLE snippets (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     document_id TEXT REFERENCES documents(id), text TEXT NOT NULL, created_at TEXT NOT NULL);`,
]

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] }
const SNAPSHOT_EVERY_MS = 10 * 60 * 1000
const SNAPSHOTS_KEPT = 40

function plainText(node, out = []) {
  if (!node) return out
  if (node.type === 'text') out.push(node.text)
  else if (node.type === 'hardBreak') out.push('\n')
  if (node.content) {
    for (const child of node.content) plainText(child, out)
    out.push('\n')
  }
  return out
}

function countText(content) {
  const text = plainText(content).join('')
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’\-]*/gu)
  return { words: words ? words.length : 0, chars: [...text.replace(/\n/g, '')].length }
}

function sniffImage(buf) {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['image/png', 'png']
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg']
  if (buf.length > 6 && /^GIF8[79]a/.test(buf.toString('latin1', 0, 6))) return ['image/gif', 'gif']
  return null
}

// Search ignores case, Arabic vowel marks and the usual letter variants.
// `map` leads every folded character back to its place in the original.
function fold(text) {
  let out = ''
  const map = []
  for (let i = 0; i < text.length; i++) {
    let c = text[i]
    if (/[\u0640\u064B-\u065F\u0670]/.test(c)) continue
    c = c.toLowerCase()[0].replace(/[أإآٱ]/, 'ا').replace('ى', 'ي').replace('ة', 'ه')
    out += c
    map.push(i)
  }
  return { out, map }
}

function findIn(text, needle) {
  const { out, map } = fold(text)
  const at = out.indexOf(needle)
  if (at === -1) return []
  const found = []
  for (let i = at; i !== -1; i = out.indexOf(needle, i + needle.length)) {
    const start = map[i], end = map[i + needle.length - 1] + 1
    const from = Math.max(0, start - 40)
    found.push({ start, match: text.slice(start, end), snippet: (from ? '…' : '') + text.slice(from, end + 70) })
  }
  return found
}

function searchable(content) {
  const blocks = [], feet = [], notes = new Map()
  ;(function walk(node) {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock') {
      let text = ''
      for (const child of node.content || []) {
        if (child.type === 'text') {
          text += child.text
          const mark = (child.marks || []).find((m) => m.type === 'comment')
          if (mark?.attrs.note) notes.set(mark.attrs.id, mark.attrs.note)
        } else if (child.type === 'hardBreak') text += '\n'
        else if (child.type === 'footnote') feet.push(child.attrs?.text || '')
      }
      blocks.push(text)
    } else for (const child of node.content || []) walk(child)
  })(content)
  return { blocks, feet, notes }
}

const occurrences = (text, match, before) => {
  let n = 0
  for (let i = text.indexOf(match); i !== -1 && i < before; i = text.indexOf(match, i + match.length)) n++
  return n
}

const docMeta = (r) => ({
  id: r.id, projectId: r.project_id, parentId: r.parent_id, kind: r.kind, area: r.area,
  title: r.title, docType: r.doc_type, status: r.status, wordCount: r.word_count,
  charCount: r.char_count, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at,
})

function openStore(root, { now = () => new Date() } = {}) {
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true })
  const db = new DatabaseSync(path.join(root, 'library.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;')

  const version = db.prepare('PRAGMA user_version').get().user_version
  if (version > MIGRATIONS.length) {
    db.close()
    throw new Error('This library was created by a newer version of the app.')
  }
  // Keep a copy of an existing library exactly as it was before changing it.
  if (version > 0 && version < MIGRATIONS.length) {
    fs.mkdirSync(path.join(root, 'backups'), { recursive: true })
    const copy = path.join(root, 'backups', `before-upgrade-v${version}.sqlite`)
    if (!fs.existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy)
  }
  for (let i = version; i < MIGRATIONS.length; i++) {
    tx(() => { db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version=${i + 1}`) })
  }

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const stamp = () => now().toISOString()
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)

  function liveDoc(id) {
    const row = get('SELECT * FROM documents WHERE id=?', id)
    if (!row) throw new Error('Document not found')
    return row
  }
  const nextPosition = (projectId, area, parentId) =>
    get('SELECT COALESCE(MAX(position),0)+1 AS p FROM documents WHERE project_id=? AND area=? AND parent_id IS ?', projectId, area, parentId).p

  const api = {
    listProjects: () => all('SELECT id, title FROM projects WHERE deleted_at IS NULL ORDER BY created_at'),

    search(query) {
      const needle = fold(String(query).trim()).out
      if (needle.length < 2) return []
      const rows = all(`SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.kind='document' AND d.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY d.updated_at DESC`)
      const results = []
      for (const row of rows) {
        const { blocks, feet, notes } = searchable(JSON.parse(row.content))
        const hits = []
        const title = findIn(row.title, needle)[0]
        if (title) hits.push({ kind: 'title', snippet: row.title, match: title.match, nth: 0 })
        blocks.forEach((block, i) => {
          for (const hit of findIn(block, needle)) {
            if (hits.length >= 6) return
            const nth = blocks.slice(0, i).reduce((n, b) => n + occurrences(b, hit.match, Infinity), 0) + occurrences(block, hit.match, hit.start)
            hits.push({ kind: 'text', snippet: hit.snippet, match: hit.match, nth })
          }
        })
        feet.forEach((text, nth) => { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'footnote', snippet: hit.snippet, match: hit.match, nth }) })
        for (const [noteId, text] of notes) { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'note', snippet: hit.snippet, match: hit.match, nth: 0, noteId }) }
        if (hits.length) results.push({ documentId: row.id, projectId: row.project_id, title: row.title, projectTitle: row.project_title, hits })
        if (results.length >= 50) break
      }
      return results
    },

    // Everything the Home screen shows, in one read.
    home(lastDocumentId) {
      const projects = all(`SELECT p.id, p.title, p.cover_asset_id AS coverId,
          COUNT(d.id) AS pages,
          COALESCE(SUM(CASE WHEN d.area='manuscript' THEN d.word_count ELSE 0 END),0) AS words,
          MAX(p.updated_at, COALESCE(MAX(d.updated_at), p.updated_at)) AS updatedAt
        FROM projects p LEFT JOIN documents d ON d.project_id=p.id AND d.kind='document' AND d.deleted_at IS NULL
        WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY updatedAt DESC`)
      const live = `SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.kind='document' AND d.deleted_at IS NULL AND p.deleted_at IS NULL`
      const withProject = (r) => ({ ...docMeta(r), projectTitle: r.project_title })
      const recent = all(`${live} ORDER BY d.updated_at DESC LIMIT 7`)
      const last = (lastDocumentId && get(`${live} AND d.id=?`, lastDocumentId)) || recent[0]
      const excerpt = last && plainText(JSON.parse(last.content)).join('').split('\n').map((l) => l.trim()).filter(Boolean).pop()
      return {
        projects,
        resume: last ? { ...withProject(last), excerpt: [...(excerpt || '')].slice(-240).join('') } : null,
        recent: recent.filter((r) => r.id !== last?.id).slice(0, 6).map(withProject),
      }
    },
    listBoards: (projectId) => all('SELECT id, title FROM boards WHERE project_id=? AND deleted_at IS NULL ORDER BY created_at', projectId),
    createBoard(projectId, title = 'Untitled canvas') {
      const id = randomUUID(), at = stamp()
      run('INSERT INTO boards VALUES (?,?,?,?,?,?,NULL)', id, projectId, title, JSON.stringify({ nodes: [], edges: [] }), at, at)
      return { id, title }
    },
    getBoard(id) {
      const row = get('SELECT * FROM boards WHERE id=?', id)
      if (!row) throw new Error('Canvas not found')
      return { id: row.id, projectId: row.project_id, title: row.title, data: JSON.parse(row.data) }
    },
    saveBoard(id, { title, data }) {
      const row = get('SELECT * FROM boards WHERE id=?', id)
      if (!row) throw new Error('Canvas not found')
      if (data !== undefined && !(Array.isArray(data?.nodes) && Array.isArray(data?.edges))) throw new Error('Refusing to save an invalid canvas')
      run('UPDATE boards SET title=?, data=?, updated_at=? WHERE id=?', title ?? row.title, data ? JSON.stringify(data) : row.data, stamp(), id)
    },
    deleteBoard(id) { run('UPDATE boards SET deleted_at=? WHERE id=?', stamp(), id) },
    restoreBoard(id) { run('UPDATE boards SET deleted_at=NULL WHERE id=?', id) },

    addSnippet({ projectId, documentId, text }) {
      if (!String(text).trim()) throw new Error('Select some words first')
      run('INSERT INTO snippets VALUES (?,?,?,?,?)', randomUUID(), projectId, documentId ?? null, String(text).trim(), stamp())
    },
    listSnippets: (projectId) => all(`SELECT s.id, s.text, d.id AS documentId, d.title FROM snippets s
      LEFT JOIN documents d ON d.id=s.document_id AND d.deleted_at IS NULL WHERE s.project_id=? ORDER BY s.created_at DESC`, projectId),
    removeSnippet(id) { run('DELETE FROM snippets WHERE id=?', id) },

    trash() {
      const rows = all(`SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.deleted_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY d.deleted_at DESC`)
      // Pages deleted together with their section are listed as part of it.
      const inside = (r) => rows.some((s) => s.id === r.parent_id && s.deleted_at === r.deleted_at)
      return {
        boards: all(`SELECT b.id, b.title, b.deleted_at AS deletedAt, p.title AS projectTitle FROM boards b JOIN projects p ON p.id=b.project_id
          WHERE b.deleted_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY b.deleted_at DESC`),
        projects: all('SELECT id, title, deleted_at AS deletedAt FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'),
        documents: rows.filter((r) => !inside(r)).map((r) => ({
          ...docMeta(r), projectTitle: r.project_title, deletedAt: r.deleted_at,
          pagesInside: rows.filter((c) => c.parent_id === r.id && c.deleted_at === r.deleted_at).length,
        })),
      }
    },
    restoreFromTrash(id) {
      const row = liveDoc(id)
      const together = all('SELECT id FROM documents WHERE parent_id=? AND deleted_at=?', id, row.deleted_at).map((r) => r.id)
      api.restoreDocuments([id, ...together])
    },

    // Drag and drop. Dropping on a page takes its place; dropping a page on a
    // section files it inside; a null target sends it to the end of the list.
    placeDocument(id, targetId) {
      tx(() => {
        const row = liveDoc(id)
        const target = targetId ? liveDoc(targetId) : null
        if (target && (target.id === id || target.project_id !== row.project_id || target.area !== row.area)) return
        const into = target && target.kind === 'section' && row.kind === 'document'
        const parent = !target ? null : into ? target.id : target.parent_id
        if (row.kind === 'section' && parent) return
        const siblings = all('SELECT id FROM documents WHERE project_id=? AND area=? AND parent_id IS ? AND deleted_at IS NULL ORDER BY position',
          row.project_id, row.area, parent).map((s) => s.id)
        const from = siblings.indexOf(id), to = siblings.indexOf(targetId)
        const order = siblings.filter((s) => s !== id)
        if (into || !target) order.push(id)
        else order.splice(order.indexOf(targetId) + (from !== -1 && from < to ? 1 : 0), 0, id)
        run('UPDATE documents SET parent_id=? WHERE id=?', parent, id)
        order.forEach((sid, n) => run('UPDATE documents SET position=? WHERE id=?', n + 1, sid))
      })
    },

    setProjectCover(id, assetId) {
      if (assetId && !get('SELECT 1 AS ok FROM assets WHERE id=? AND project_id=?', assetId, id)) throw new Error('Image not found')
      run('UPDATE projects SET cover_asset_id=? WHERE id=?', assetId, id)
    },

    createProject(title = 'Untitled Project') {
      const id = randomUUID(), at = stamp()
      run('INSERT INTO projects (id, title, created_at, updated_at) VALUES (?,?,?,?)', id, title, at, at)
      return { id, title }
    },
    renameProject(id, title) {
      run('UPDATE projects SET title=?, updated_at=? WHERE id=?', title, stamp(), id)
    },
    deleteProject(id) { run('UPDATE projects SET deleted_at=? WHERE id=?', stamp(), id) },
    restoreProject(id) { run('UPDATE projects SET deleted_at=NULL WHERE id=?', id) },
    listDeletedProjects: () => all('SELECT id, title FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'),

    listDocuments: (projectId) =>
      all('SELECT * FROM documents WHERE project_id=? AND deleted_at IS NULL ORDER BY position', projectId).map(docMeta),
    listDeletedDocuments: (projectId) =>
      all('SELECT * FROM documents WHERE project_id=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC', projectId).map(docMeta),

    getDocument(id) {
      const row = liveDoc(id)
      return { ...docMeta(row), content: JSON.parse(row.content) }
    },

    createDocument({ projectId, area = 'manuscript', parentId = null, kind = 'document', title, docType, content = EMPTY_DOC }) {
      const id = randomUUID(), at = stamp()
      const { words, chars } = countText(content)
      run(`INSERT INTO documents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`,
        id, projectId, parentId, kind, area,
        title ?? (kind === 'section' ? 'New Section' : 'Untitled'),
        docType ?? { manuscript: 'Chapter', notes: 'Note', research: 'Research' }[area],
        'Draft', JSON.stringify(content), words, chars, nextPosition(projectId, area, parentId), at, at)
      return docMeta(liveDoc(id))
    },

    // The single write path for editing. Only the supplied fields change.
    saveDocument(id, patch) {
      return tx(() => {
        const row = liveDoc(id)
        const content = patch.content === undefined ? row.content : JSON.stringify(patch.content)
        if (patch.content !== undefined && patch.content?.type !== 'doc') throw new Error('Refusing to save invalid content')
        const title = patch.title ?? row.title
        if (content !== row.content) {
          const last = get('SELECT created_at FROM revisions WHERE document_id=? ORDER BY created_at DESC LIMIT 1', id)
          if (!last || now() - new Date(last.created_at) >= SNAPSHOT_EVERY_MS) {
            run('INSERT INTO revisions VALUES (?,?,?,?,?)', randomUUID(), id, row.title, row.content, stamp())
            run(`DELETE FROM revisions WHERE document_id=? AND id NOT IN
                 (SELECT id FROM revisions WHERE document_id=? ORDER BY created_at DESC LIMIT ${SNAPSHOTS_KEPT})`, id, id)
          }
        }
        const { words, chars } = countText(JSON.parse(content))
        run(`UPDATE documents SET title=?, content=?, doc_type=?, status=?, word_count=?, char_count=?, updated_at=? WHERE id=?`,
          title, content, patch.docType ?? row.doc_type, patch.status ?? row.status, words, chars, stamp(), id)
        return docMeta(liveDoc(id))
      })
    },

    duplicateDocument(id) {
      const row = liveDoc(id)
      return api.createDocument({
        projectId: row.project_id, area: row.area, parentId: row.parent_id,
        title: `${row.title} (new draft)`, docType: row.doc_type, content: JSON.parse(row.content),
      })
    },

    // Swap with the previous (-1) or next (+1) sibling.
    moveDocument(id, direction) {
      tx(() => {
        const row = liveDoc(id)
        const siblings = all('SELECT id FROM documents WHERE project_id=? AND area=? AND parent_id IS ? AND deleted_at IS NULL ORDER BY position',
          row.project_id, row.area, row.parent_id).map((s) => s.id)
        const i = siblings.indexOf(id), j = i + direction
        if (j < 0 || j >= siblings.length) return
        ;[siblings[i], siblings[j]] = [siblings[j], siblings[i]]
        siblings.forEach((sid, n) => run('UPDATE documents SET position=? WHERE id=?', n + 1, sid))
      })
    },

    setParent(id, parentId) {
      const row = liveDoc(id)
      if (row.kind !== 'document') throw new Error('Sections cannot be nested')
      if (parentId) {
        const parent = liveDoc(parentId)
        if (parent.kind !== 'section' || parent.project_id !== row.project_id || parent.area !== row.area) throw new Error('Invalid section')
      }
      run('UPDATE documents SET parent_id=?, position=? WHERE id=?', parentId, nextPosition(row.project_id, row.area, parentId), id)
    },

    // Deletion only hides. A section takes its documents with it.
    deleteDocument(id) {
      return tx(() => {
        const ids = [id, ...all('SELECT id FROM documents WHERE parent_id=? AND deleted_at IS NULL', id).map((r) => r.id)]
        const at = stamp()
        for (const each of ids) run('UPDATE documents SET deleted_at=? WHERE id=?', at, each)
        return ids
      })
    },
    restoreDocuments(ids) {
      tx(() => {
        for (const id of ids) run('UPDATE documents SET deleted_at=NULL WHERE id=?', id)
        // Never leave a restored document hidden inside a deleted section.
        run(`UPDATE documents SET parent_id=NULL WHERE deleted_at IS NULL AND parent_id IN
             (SELECT id FROM documents WHERE deleted_at IS NOT NULL)`)
      })
    },

    importAsset({ projectId, bytes, name, width, height, reference = false }) {
      const buf = Buffer.from(bytes)
      const type = sniffImage(buf)
      if (!type) throw new Error('Only PNG, JPEG, GIF and WebP images are supported')
      const id = randomUUID()
      const file = path.join(projectId, `${id}.${type[1]}`)
      const full = path.join(root, 'assets', file)
      if (!get('SELECT 1 AS ok FROM projects WHERE id=?', projectId)) throw new Error('Project not found')
      fs.mkdirSync(path.dirname(full), { recursive: true })
      const temp = `${full}.tmp`
      const fd = fs.openSync(temp, 'w')
      try { fs.writeFileSync(fd, buf); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
      fs.renameSync(temp, full)
      run('INSERT INTO assets VALUES (?,?,?,?,?,?,?,?,?,?)', id, projectId, file, name || 'image', type[0],
        width || 0, height || 0, reference ? 1 : 0, '', stamp())
      return { id, name: name || 'image', caption: '', width, height }
    },
    getAsset(id) {
      const row = get('SELECT * FROM assets WHERE id=?', id)
      if (!row) return null
      return { path: path.join(root, 'assets', row.file), mime: row.mime, width: row.width, height: row.height }
    },
    listReferences: (projectId) =>
      all('SELECT id, name, caption, width, height FROM assets WHERE project_id=? AND in_reference=1 ORDER BY created_at DESC', projectId),
    updateReference(id, { caption, inReference }) {
      if (caption !== undefined) run('UPDATE assets SET caption=? WHERE id=?', caption, id)
      // The file stays on disk: a page may still use it.
      if (inReference !== undefined) run('UPDATE assets SET in_reference=? WHERE id=?', inReference ? 1 : 0, id)
    },

    // One consistent copy of the database per day, newest 14 kept.
    backup() {
      const dir = path.join(root, 'backups')
      fs.mkdirSync(dir, { recursive: true })
      const target = path.join(dir, `library-${stamp().slice(0, 10)}.sqlite`)
      if (!fs.existsSync(target)) {
        fs.rmSync(`${target}.tmp`, { force: true })
        db.prepare('VACUUM INTO ?').run(`${target}.tmp`)
        fs.renameSync(`${target}.tmp`, target)
      }
      const old = fs.readdirSync(dir).filter((f) => f.startsWith('library-') && f.endsWith('.sqlite')).sort().slice(0, -14)
      for (const f of old) fs.rmSync(path.join(dir, f))
    },
    close: () => db.close(),
  }
  return api
}

module.exports = { openStore, countText, sniffImage }
