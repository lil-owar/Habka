// Earlier versions of a page. They are recorded while saving (see documents.cjs).
const { randomUUID } = require('node:crypto')
const { plainText, countText } = require('./text.cjs')
const { docMeta } = require('./shared.cjs')
const { liveDocument, SNAPSHOTS_KEPT } = require('./documents.cjs')

function revisionsMethods({ tx, get, all, run, stamp }) {
  const revision = (documentId, id) => {
    const row = get('SELECT * FROM revisions WHERE id=? AND document_id=?', id, documentId)
    if (!row) throw new Error('Version not found')
    return row
  }

  return {
    listRevisions: (documentId) =>
      all('SELECT * FROM revisions WHERE document_id=? ORDER BY created_at DESC, rowid DESC', documentId).map((r) => {
        const content = JSON.parse(r.content)
        return {
          id: r.id, createdAt: r.created_at, title: r.title, words: countText(content).words,
          preview: plainText(content).join('').replace(/\s+/g, ' ').trim().slice(0, 90),
        }
      }),

    getRevision(documentId, id) {
      const row = revision(documentId, id)
      return { id, title: row.title, content: JSON.parse(row.content), createdAt: row.created_at }
    },

    // The page as it is now is kept as a version first, so restoring can be undone.
    restoreRevision(documentId, id) {
      return tx(() => {
        const old = revision(documentId, id)
        const current = liveDocument(get, documentId)
        run('INSERT INTO revisions VALUES (?,?,?,?,?)', randomUUID(), documentId, current.title, current.content, stamp())
        const { words, chars } = countText(JSON.parse(old.content))
        run('UPDATE documents SET title=?, content=?, word_count=?, char_count=?, updated_at=? WHERE id=?',
          old.title, old.content, words, chars, stamp(), documentId)
        run(`DELETE FROM revisions WHERE document_id=? AND id NOT IN
             (SELECT id FROM revisions WHERE document_id=? ORDER BY created_at DESC, rowid DESC LIMIT ${SNAPSHOTS_KEPT})`, documentId, documentId)
        return docMeta(liveDocument(get, documentId))
      })
    },
  }
}

module.exports = { revisionsMethods }
