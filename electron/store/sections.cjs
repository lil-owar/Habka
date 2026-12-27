// Adding and removing the optional sections of a project.
const { SECTIONS, sectionList, showSection } = require('./shared.cjs')

// What each section holds: live rows of one project.
const CONTENT = {
  notes: { table: 'documents', where: "area='notes'" },
  research: { table: 'documents', where: "area='research'" },
  canvas: { table: 'boards', where: '1' },
  characters: { table: 'characters', where: '1' },
}

function sectionsMethods({ tx, get, run, stamp }) {
  const check = (key) => { if (!SECTIONS.includes(key)) throw new Error('Unknown section') }
  const holds = (projectId, key) => {
    const { table, where } = CONTENT[key]
    return get(`SELECT COUNT(*) AS n FROM ${table} WHERE project_id=? AND deleted_at IS NULL AND ${where}`, projectId).n
  }

  return {
    sectionContents(projectId, key) { check(key); return holds(projectId, key) },

    addSection(projectId, key) { check(key); showSection(get, run, projectId, key) },

    // Removing a section empties it into the Trash, so it can still be brought back.
    removeSection(projectId, key) {
      check(key)
      return tx(() => {
        const n = holds(projectId, key)
        const { table, where } = CONTENT[key]
        run(`UPDATE ${table} SET deleted_at=? WHERE project_id=? AND deleted_at IS NULL AND ${where}`, stamp(), projectId)
        const row = get('SELECT sections FROM projects WHERE id=?', projectId)
        if (row) run('UPDATE projects SET sections=? WHERE id=?', sectionList(row.sections).filter((s) => s !== key).join(','), projectId)
        return n
      })
    },

    setCharacterPeek(projectId, on) { run('UPDATE projects SET character_peek=? WHERE id=?', on ? 1 : 0, projectId) },
  }
}

module.exports = { sectionsMethods }
