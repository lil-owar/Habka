// Images and the passages kept as references.
const { assetPath } = require('./paths.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

function sniffImage(buf) {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['image/png', 'png']
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg']
  if (buf.length > 6 && /^GIF8[79]a/.test(buf.toString('latin1', 0, 6))) return ['image/gif', 'gif']
  return null
}

const MAX_PDF = 200 * 1024 * 1024

function referencesMethods({ root, get, all, run, stamp }) {
  // Written beside its final name, then renamed, so a half-written file is never used.
  function writeAsset({ projectId, buf, type, name, width, height, reference }) {
    const id = randomUUID()
    const file = path.join(projectId, `${id}.${type[1]}`)
    const full = assetPath(root, file)
    if (!get('SELECT 1 AS ok FROM projects WHERE id=?', projectId)) throw new Error('Project not found')
    fs.mkdirSync(path.dirname(full), { recursive: true })
    const temp = `${full}.tmp`
    const fd = fs.openSync(temp, 'wx')
    try { fs.writeFileSync(fd, buf); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
    fs.renameSync(temp, full)
    run('INSERT INTO assets VALUES (?,?,?,?,?,?,?,?,?,?)', id, projectId, file, name, type[0],
      width || 0, height || 0, reference ? 1 : 0, '', stamp())
    return id
  }

  return {
    addDraft({ projectId, documentId, text, fragment }) {
      const page = get('SELECT title FROM documents WHERE project_id=? AND id=? AND deleted_at IS NULL', projectId, documentId)
      if (!page || !text.trim() || !fragment?.content?.length) throw new Error('Invalid draft')
      run('INSERT INTO drafts VALUES (?,?,?,?,?,?)', randomUUID(), projectId, page.title, text, JSON.stringify(fragment), stamp())
    },
    listDrafts(projectId) {
      return all('SELECT id, title, text, fragment FROM drafts WHERE project_id=? ORDER BY created_at DESC, rowid DESC', projectId)
        .map(row => ({ ...row, fragment: JSON.parse(row.fragment) }))
    },
    removeDraft(projectId, id) { run('DELETE FROM drafts WHERE project_id=? AND id=?', projectId, id) },

    addSnippet({ projectId, documentId, text }) {
      if (!String(text).trim()) throw new Error('Select some words first')
      run('INSERT INTO snippets VALUES (?,?,?,?,?)', randomUUID(), projectId, documentId ?? null, String(text).trim(), stamp())
    },

    listSnippets: (projectId) => all(`SELECT s.id, s.text, d.id AS documentId, d.title FROM snippets s
      LEFT JOIN documents d ON d.id=s.document_id AND d.deleted_at IS NULL WHERE s.project_id=? ORDER BY s.created_at DESC`, projectId),

    removeSnippet(id) { run('DELETE FROM snippets WHERE id=?', id) },

    importAsset({ projectId, bytes, name, width, height, reference = false }) {
      const buf = Buffer.from(bytes)
      const type = sniffImage(buf)
      if (!type) throw new Error('Only PNG, JPEG, GIF and WebP images are supported')
      const id = writeAsset({ projectId, buf, type, name: name || 'image', width, height, reference })
      return { id, name: name || 'image', caption: '', width, height }
    },

    // A PDF kept for the canvas. It is stored as it is and opened by the system.
    importPdf({ projectId, bytes, name }) {
      const buf = Buffer.from(bytes)
      if (buf.toString('latin1', 0, 5) !== '%PDF-') throw new Error('This is not a PDF file')
      if (buf.length > MAX_PDF) throw new Error('PDF files up to 200 MB can be added')
      const id = writeAsset({ projectId, buf, type: ['application/pdf', 'pdf'], name: name || 'document.pdf' })
      return { id, name: name || 'document.pdf', size: buf.length }
    },

    getAsset(id) {
      const row = get('SELECT * FROM assets WHERE id=?', id)
      if (!row) return null
      return { path: assetPath(root, row.file), mime: row.mime, width: row.width, height: row.height }
    },

    listReferences: (projectId) =>
      all('SELECT id, name, caption, width, height FROM assets WHERE project_id=? AND in_reference=1 ORDER BY created_at DESC', projectId),

    updateReference(id, { caption, inReference }) {
      if (caption !== undefined) run('UPDATE assets SET caption=? WHERE id=?', caption, id)
      // The file stays on disk: a page may still use it.
      if (inReference !== undefined) run('UPDATE assets SET in_reference=? WHERE id=?', inReference ? 1 : 0, id)
    },
  }
}

module.exports = { referencesMethods, sniffImage }
