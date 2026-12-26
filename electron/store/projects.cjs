// Projects and their covers.
const { randomUUID } = require('node:crypto')

function projectsMethods({ get, all, run, stamp }) {
  return {
    listProjects: () => all('SELECT id, title FROM projects WHERE deleted_at IS NULL ORDER BY created_at'),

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

    setProjectCoverStyle(id, style) {
      run('UPDATE projects SET cover_style=? WHERE id=?', String(style).slice(0, 40), id)
    },

    setProjectCover(id, assetId) {
      if (assetId && !get('SELECT 1 AS ok FROM assets WHERE id=? AND project_id=?', assetId, id)) throw new Error('Image not found')
      run('UPDATE projects SET cover_asset_id=? WHERE id=?', assetId, id)
    },
  }
}

module.exports = { projectsMethods }
