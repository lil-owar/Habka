const docMeta = (r) => ({
  id: r.id, projectId: r.project_id, parentId: r.parent_id, kind: r.kind, area: r.area,
  title: r.title, docType: r.doc_type, status: r.status, wordCount: r.word_count,
  charCount: r.char_count, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at,
})

module.exports = { docMeta }
