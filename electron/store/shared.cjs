const docMeta = (r) => ({
  id: r.id, projectId: r.project_id, parentId: r.parent_id, kind: r.kind, area: r.area,
  title: r.title, docType: r.doc_type, status: r.status, wordCount: r.word_count,
  charCount: r.char_count, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at,
})

// The parts of a project that can be added and removed. The manuscript is not
// one of them: every project has it.
const SECTIONS = ['notes', 'research', 'canvas', 'characters']

const sectionList = (value) => SECTIONS.filter((key) => String(value ?? '').split(',').includes(key))

// Anything that puts content in a section also shows it, so nothing is ever
// stored somewhere the writer cannot see.
function showSection(get, run, projectId, key) {
  if (!SECTIONS.includes(key)) return
  const row = get('SELECT sections FROM projects WHERE id=?', projectId)
  if (!row || sectionList(row.sections).includes(key)) return
  run('UPDATE projects SET sections=? WHERE id=?', sectionList(`${row.sections},${key}`).join(','), projectId)
}

module.exports = { docMeta, SECTIONS, sectionList, showSection }
