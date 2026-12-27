// Characters of a project and the relationships between them.
const { randomUUID } = require('node:crypto')
const { showSection } = require('./shared.cjs')

// The long, optional parts of a profile.
const FIELDS = ['appearance', 'personality', 'background', 'goals', 'strengths', 'fears', 'secrets', 'notes', 'free']

const characterMeta = (r) => ({
  id: r.id, projectId: r.project_id, name: r.name, alias: r.alias, role: r.role, summary: r.summary,
  portraitId: r.portrait_asset_id, tags: JSON.parse(r.tags), fields: JSON.parse(r.fields),
  position: r.position, x: r.x, y: r.y, createdAt: r.created_at, updatedAt: r.updated_at,
})

const relationshipMeta = (r) => ({
  id: r.id, projectId: r.project_id, fromId: r.from_id, toId: r.to_id, type: r.type,
  description: r.description, directed: Boolean(r.directed),
})

function charactersMethods({ tx, get, all, run, stamp }) {
  const row = (id) => {
    const found = get('SELECT * FROM characters WHERE id=?', id)
    if (!found) throw new Error('Character not found')
    return found
  }
  const link = (id) => {
    const found = get('SELECT * FROM relationships WHERE id=?', id)
    if (!found) throw new Error('Relationship not found')
    return found
  }
  const live = (projectId) => all('SELECT * FROM characters WHERE project_id=? AND deleted_at IS NULL ORDER BY position, created_at', projectId)
  const short = (value) => String(value ?? '').slice(0, 2000)

  return {
    listCharacters(projectId) {
      return {
        characters: live(projectId).map(characterMeta),
        // A relationship is shown only while both of its characters are.
        relationships: all(`SELECT r.* FROM relationships r
          JOIN characters a ON a.id=r.from_id AND a.deleted_at IS NULL
          JOIN characters b ON b.id=r.to_id AND b.deleted_at IS NULL
          WHERE r.project_id=? ORDER BY r.created_at`, projectId).map(relationshipMeta),
      }
    },

    createCharacter(projectId, name = 'New character') {
      const id = randomUUID(), at = stamp()
      const position = get('SELECT COALESCE(MAX(position),0)+1 AS p FROM characters WHERE project_id=?', projectId).p
      run('INSERT INTO characters (id, project_id, name, position, created_at, updated_at) VALUES (?,?,?,?,?,?)',
        id, projectId, short(name), position, at, at)
      showSection(get, run, projectId, 'characters')
      return characterMeta(row(id))
    },

    // Only the supplied parts change. A place on the map is not an edit of the character.
    saveCharacter(id, patch) {
      return tx(() => {
        const old = row(id)
        if (patch.portraitId && !get('SELECT 1 AS ok FROM assets WHERE id=? AND project_id=?', patch.portraitId, old.project_id)) throw new Error('Image not found')
        if (patch.tags !== undefined && !Array.isArray(patch.tags)) throw new Error('Refusing to save invalid tags')
        const text = (key) => patch[key] === undefined ? old[key] : short(patch[key])
        const tags = patch.tags === undefined ? old.tags : JSON.stringify([...new Set(patch.tags.map((t) => short(t).trim()).filter(Boolean))])
        const fields = JSON.parse(old.fields)
        for (const [key, value] of Object.entries(patch.fields ?? {})) if (FIELDS.includes(key)) fields[key] = String(value ?? '')
        const edited = Object.keys(patch).some((key) => key !== 'x' && key !== 'y')
        const at = (key) => patch[key] === undefined ? old[key] : Number.isFinite(patch[key]) ? patch[key] : null
        run(`UPDATE characters SET name=?, alias=?, role=?, summary=?, portrait_asset_id=?, tags=?, fields=?, x=?, y=?, updated_at=? WHERE id=?`,
          text('name'), text('alias'), text('role'), text('summary'),
          patch.portraitId === undefined ? old.portrait_asset_id : patch.portraitId,
          tags, JSON.stringify(fields), at('x'), at('y'), edited ? stamp() : old.updated_at, id)
        return characterMeta(row(id))
      })
    },

    // Swap with the previous (-1) or next (+1) character.
    moveCharacter(id, direction) {
      tx(() => {
        const ids = live(row(id).project_id).map((c) => c.id)
        const i = ids.indexOf(id), j = i + direction
        if (i < 0 || j < 0 || j >= ids.length) return
        ;[ids[i], ids[j]] = [ids[j], ids[i]]
        ids.forEach((each, n) => run('UPDATE characters SET position=? WHERE id=?', n + 1, each))
      })
    },

    deleteCharacter(id) { run('UPDATE characters SET deleted_at=? WHERE id=?', stamp(), id) },

    restoreCharacter(id) {
      const found = row(id)
      run('UPDATE characters SET deleted_at=NULL WHERE id=?', id)
      showSection(get, run, found.project_id, 'characters')
    },

    createRelationship({ fromId, toId, type, description = '', directed = false }) {
      const from = row(fromId), to = row(toId)
      if (from.id === to.id || from.project_id !== to.project_id) throw new Error('A relationship needs two characters of the same project')
      const id = randomUUID(), at = stamp()
      run('INSERT INTO relationships VALUES (?,?,?,?,?,?,?,?,?)', id, from.project_id, from.id, to.id,
        short(type).trim() || 'Unknown', short(description), directed ? 1 : 0, at, at)
      return relationshipMeta(link(id))
    },

    saveRelationship(id, patch) {
      const old = link(id)
      const from = patch.fromId ?? old.from_id, to = patch.toId ?? old.to_id
      if (from === to || row(from).project_id !== old.project_id || row(to).project_id !== old.project_id) throw new Error('A relationship needs two characters of the same project')
      run('UPDATE relationships SET from_id=?, to_id=?, type=?, description=?, directed=?, updated_at=? WHERE id=?', from, to,
        patch.type === undefined ? old.type : short(patch.type).trim() || 'Unknown',
        patch.description === undefined ? old.description : short(patch.description),
        patch.directed === undefined ? old.directed : patch.directed ? 1 : 0, stamp(), id)
      return relationshipMeta(link(id))
    },

    deleteRelationship(id) { run('DELETE FROM relationships WHERE id=?', id) },
  }
}

module.exports = { charactersMethods, characterMeta, FIELDS }
