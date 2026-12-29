// Permanent deletion. Only things already in the Trash can ever be removed here.
const fs = require('node:fs')
const { assetPath } = require('./paths.cjs')

const DAY = 24 * 60 * 60 * 1000

function purgeMethods({ tx, get, all, run, now, root }) {
  const marks = (ids) => ids.map(() => '?').join(',')

  // Ids of what is in the Trash, optionally only what went there before `cutoff`.
  function trashed(cutoff = '9999') {
    const ids = (sql) => all(sql, cutoff).map((r) => r.id)
    return {
      projects: ids('SELECT id FROM projects WHERE deleted_at IS NOT NULL AND deleted_at < ?'),
      documents: ids(`SELECT d.id FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.deleted_at IS NOT NULL AND d.deleted_at < ? AND p.deleted_at IS NULL`),
      boards: ids(`SELECT b.id FROM boards b JOIN projects p ON p.id=b.project_id
        WHERE b.deleted_at IS NOT NULL AND b.deleted_at < ? AND p.deleted_at IS NULL`),
      characters: ids(`SELECT c.id FROM characters c JOIN projects p ON p.id=c.project_id
        WHERE c.deleted_at IS NOT NULL AND c.deleted_at < ? AND p.deleted_at IS NULL`),
    }
  }

  function removeDocuments(ids) {
    for (const id of ids) {
      // Anything still pointing at a removed section moves out of it first.
      run('UPDATE documents SET parent_id=NULL WHERE parent_id=?', id)
      run('DELETE FROM revisions WHERE document_id=?', id)
      run('UPDATE snippets SET document_id=NULL WHERE document_id=?', id)
      run('DELETE FROM external_links WHERE source_id=?', id)
    }
    for (const id of ids) run('DELETE FROM documents WHERE id=?', id)
  }

  function removeCharacters(ids) {
    for (const id of ids) {
      run('DELETE FROM relationships WHERE from_id=? OR to_id=?', id, id)
      run('DELETE FROM characters WHERE id=?', id)
    }
  }

  // A picture copied into another project is still in use there, so it moves
  // to that project instead of being deleted with this one.
  function removeProject(id, files) {
    removeDocuments(all('SELECT id FROM documents WHERE project_id=?', id).map((r) => r.id))
    run('DELETE FROM snippets WHERE project_id=?', id)
    run('DELETE FROM boards WHERE project_id=?', id)
    removeCharacters(all('SELECT id FROM characters WHERE project_id=?', id).map((r) => r.id))
    for (const asset of all('SELECT id, file FROM assets WHERE project_id=?', id)) {
      const like = `%${asset.id}%`
      const user = get(`SELECT project_id FROM documents WHERE project_id<>? AND content LIKE ?
        UNION SELECT d.project_id FROM revisions r JOIN documents d ON d.id=r.document_id WHERE d.project_id<>? AND r.content LIKE ?
        UNION SELECT project_id FROM boards WHERE project_id<>? AND data LIKE ?
        UNION SELECT id FROM projects WHERE id<>? AND cover_asset_id=?`, id, like, id, like, id, like, id, asset.id)
      if (user) run('UPDATE assets SET project_id=?, in_reference=0 WHERE id=?', user.project_id, asset.id)
      else {
        run('DELETE FROM assets WHERE id=?', asset.id)
        files.push(assetPath(root, asset.file))
      }
    }
    run('DELETE FROM external_links WHERE source_id=?', id)
    run('DELETE FROM projects WHERE id=?', id)
  }

  function purge({ projects = [], documents = [], boards = [], characters = [] }) {
    const files = []
    tx(() => {
      removeDocuments(documents)
      if (boards.length) run(`DELETE FROM boards WHERE id IN (${marks(boards)})`, ...boards)
      removeCharacters(characters)
      for (const id of projects) removeProject(id, files)
    })
    // Files go only after the database no longer mentions them.
    for (const file of files) fs.rmSync(file, { force: true })
    return projects.length + documents.length + boards.length + characters.length
  }

  const cutoffFor = (days) => new Date(now() - days * DAY).toISOString()
  const valid = (days) => Number.isInteger(days) && days > 0
  const count = (t) => t.projects.length + t.documents.length + t.boards.length + t.characters.length

  return {
    purgeProject(id) {
      return purge({ projects: trashed().projects.filter((p) => p === id) })
    },
    // A section takes with it the pages that were deleted together with it.
    purgeDocument(id) {
      const row = get('SELECT deleted_at FROM documents WHERE id=?', id)
      if (!row?.deleted_at) return 0
      const together = all('SELECT id FROM documents WHERE parent_id=? AND deleted_at=?', id, row.deleted_at).map((r) => r.id)
      return purge({ documents: [...together, id] })
    },
    purgeBoard(id) {
      return purge({ boards: all('SELECT id FROM boards WHERE id=? AND deleted_at IS NOT NULL', id).map((r) => r.id) })
    },
    purgeCharacter(id) {
      return purge({ characters: all('SELECT id FROM characters WHERE id=? AND deleted_at IS NOT NULL', id).map((r) => r.id) })
    },
    emptyTrash: () => purge(trashed()),
    countExpired: (days) => valid(days) ? count(trashed(cutoffFor(days))) : 0,
    purgeExpired: (days) => valid(days) ? purge(trashed(cutoffFor(days))) : 0,
  }
}

module.exports = { purgeMethods }
