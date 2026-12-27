// Soft deletion: nothing here removes a row.
const { docMeta, showSection } = require('./shared.cjs')
const { liveDocument } = require('./documents.cjs')

function trashMethods({ tx, all, run, stamp, api, get }) {
  const liveDoc = (id) => liveDocument(get, id)

  return {
    trash() {
      const rows = all(`SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.deleted_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY d.deleted_at DESC`)
      // Pages deleted together with their section are listed as part of it.
      const inside = (r) => rows.some((s) => s.id === r.parent_id && s.deleted_at === r.deleted_at)
      return {
        boards: all(`SELECT b.id, b.title, b.deleted_at AS deletedAt, p.title AS projectTitle FROM boards b JOIN projects p ON p.id=b.project_id
          WHERE b.deleted_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY b.deleted_at DESC`),
        characters: all(`SELECT c.id, c.name, c.deleted_at AS deletedAt, p.title AS projectTitle FROM characters c JOIN projects p ON p.id=c.project_id
          WHERE c.deleted_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY c.deleted_at DESC`),
        projects: all('SELECT id, title, deleted_at AS deletedAt FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'),
        documents: rows.filter((r) => !inside(r)).map((r) => ({
          ...docMeta(r), projectTitle: r.project_title, deletedAt: r.deleted_at,
          pagesInside: rows.filter((c) => c.parent_id === r.id && c.deleted_at === r.deleted_at).length,
        })),
      }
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
        for (const id of ids) {
          run('UPDATE documents SET deleted_at=NULL WHERE id=?', id)
          const row = get('SELECT project_id, area FROM documents WHERE id=?', id)
          if (row) showSection(get, run, row.project_id, row.area)
        }
        // Never leave a restored document hidden inside a deleted section.
        run(`UPDATE documents SET parent_id=NULL WHERE deleted_at IS NULL AND parent_id IN
             (SELECT id FROM documents WHERE deleted_at IS NOT NULL)`)
      })
    },

    restoreFromTrash(id) {
      const row = liveDoc(id)
      const together = all('SELECT id FROM documents WHERE parent_id=? AND deleted_at=?', id, row.deleted_at).map((r) => r.id)
      api.restoreDocuments([id, ...together])
    },
  }
}

module.exports = { trashMethods }
