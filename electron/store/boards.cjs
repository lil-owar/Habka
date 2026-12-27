// Canvas boards.
const { randomUUID } = require('node:crypto')
const { showSection } = require('./shared.cjs')

function boardsMethods({ get, all, run, stamp }) {
  return {
    listBoards: (projectId) => all('SELECT id, title FROM boards WHERE project_id=? AND deleted_at IS NULL ORDER BY created_at', projectId),

    createBoard(projectId, title = 'Untitled canvas') {
      const id = randomUUID(), at = stamp()
      run('INSERT INTO boards VALUES (?,?,?,?,?,?,NULL)', id, projectId, title, JSON.stringify({ nodes: [], edges: [] }), at, at)
      showSection(get, run, projectId, 'canvas')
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

    restoreBoard(id) {
      run('UPDATE boards SET deleted_at=NULL WHERE id=?', id)
      const row = get('SELECT project_id FROM boards WHERE id=?', id)
      if (row) showSection(get, run, row.project_id, 'canvas')
    },
  }
}

module.exports = { boardsMethods }
