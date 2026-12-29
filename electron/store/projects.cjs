// Projects and their covers.
const { randomUUID } = require('node:crypto')
const { sectionList } = require('./shared.cjs')

function projectsMethods({ get, all, run, stamp, tx, api }) {
  function assign(id, group) {
    run('INSERT INTO shelf(project_id,group_id) VALUES (?,?) ON CONFLICT(project_id) DO UPDATE SET group_id=excluded.group_id', id, group)
  }
  return {
    saveGroup(id, name, members) {
      const title = name.trim()
      if (!title || title.length > 80) throw new Error('Invalid group name')
      return tx(() => {
        if (id) {
          if (!get('SELECT id FROM project_groups WHERE id=?', id)) throw new Error('Unknown group')
          run('UPDATE project_groups SET name=? WHERE id=?', title, id)
          run('UPDATE shelf SET group_id=NULL WHERE group_id=? AND project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL)', id)
        } else {
          id = randomUUID()
          run('INSERT INTO project_groups VALUES (?, ?)', id, title)
        }
        for (const projectId of members) assign(projectId, id)
        return id
      })
    },
    deleteGroup(id) { run('DELETE FROM project_groups WHERE id=?', id) },
    groupProject: assign,
    pinProject(id, pinned) {
      run('INSERT INTO shelf(project_id,pinned) VALUES (?,?) ON CONFLICT(project_id) DO UPDATE SET pinned=excluded.pinned', id, pinned ? 1 : 0)
    },
    markOpened(id) {
      run('INSERT INTO shelf(project_id,opened_at) VALUES (?,?) ON CONFLICT(project_id) DO UPDATE SET opened_at=excluded.opened_at', id, stamp())
    },
    listProjects: () => all('SELECT id, title, sections, character_peek FROM projects WHERE deleted_at IS NULL ORDER BY created_at')
      .map((r) => ({ id: r.id, title: r.title, sections: sectionList(r.sections), characterPeek: Boolean(r.character_peek) })),

    saveProjectDetails({ id, title, bookType, genres, chapter, groupId }) {
      const name = title.trim()
      if (!name || typeof bookType !== 'string' || !Array.isArray(genres) || genres.some(g => typeof g !== 'string')) {
        throw new Error('Invalid project details')
      }
      return tx(() => {
        if (id) {
          const current = get('SELECT title FROM projects WHERE id=? AND deleted_at IS NULL', id)
          if (!current) throw new Error('Project not found')
          if (current.title !== name) api.renameProject(id, name)
        } else {
          id = api.createProject(name).id
          api.createDocument({ projectId: id, title: chapter })
          if (groupId) assign(id, groupId)
        }
        const tags = [...new Set(genres.map(g => g.trim()).filter(Boolean))]
        run(`INSERT INTO project_details VALUES (?,?,?) ON CONFLICT(project_id)
          DO UPDATE SET book_type=excluded.book_type, genres=excluded.genres`, id, bookType.trim(), JSON.stringify(tags))
        return id
      })
    },

    createProject(title = 'Untitled Project') {
      const id = randomUUID(), at = stamp()
      run('INSERT INTO projects (id, title, created_at, updated_at) VALUES (?,?,?,?)', id, title, at, at)
      return { id, title, sections: [], characterPeek: false }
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
