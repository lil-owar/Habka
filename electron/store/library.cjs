// Whole-library reads: the Home screen and search.
const { plainText, fold, findIn, searchable, occurrences } = require('./text.cjs')
const { docMeta } = require('./shared.cjs')

function libraryMethods({ get, all }) {
  return {
    // Everything the Home screen shows, in one read.
    home(lastDocumentId) {
      const projects = all(`SELECT p.id, p.title, p.cover_asset_id AS coverId, p.cover_style AS coverStyle,
          COUNT(d.id) AS pages,
          COALESCE(SUM(CASE WHEN d.area='manuscript' THEN d.word_count ELSE 0 END),0) AS words,
          MAX(p.updated_at, COALESCE(MAX(d.updated_at), p.updated_at)) AS updatedAt
        FROM projects p LEFT JOIN documents d ON d.project_id=p.id AND d.kind='document' AND d.deleted_at IS NULL
        WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY updatedAt DESC`)
      const live = `SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.kind='document' AND d.deleted_at IS NULL AND p.deleted_at IS NULL`
      const withProject = (r) => ({ ...docMeta(r), projectTitle: r.project_title })
      const recent = all(`${live} ORDER BY d.updated_at DESC LIMIT 7`)
      const last = (lastDocumentId && get(`${live} AND d.id=?`, lastDocumentId)) || recent[0]
      const excerpt = last && plainText(JSON.parse(last.content)).join('').split('\n').map((l) => l.trim()).filter(Boolean).pop()
      return {
        projects,
        resume: last ? { ...withProject(last), excerpt: [...(excerpt || '')].slice(-240).join('') } : null,
        recent: recent.filter((r) => r.id !== last?.id).slice(0, 6).map(withProject),
      }
    },

    search(query) {
      const needle = fold(String(query).trim()).out
      if (needle.length < 2) return []
      const rows = all(`SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.kind='document' AND d.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY d.updated_at DESC`)
      const results = []
      for (const row of rows) {
        const { blocks, feet, notes } = searchable(JSON.parse(row.content))
        const hits = []
        const title = findIn(row.title, needle)[0]
        if (title) hits.push({ kind: 'title', snippet: row.title, match: title.match, nth: 0 })
        blocks.forEach((block, i) => {
          for (const hit of findIn(block, needle)) {
            if (hits.length >= 6) return
            const nth = blocks.slice(0, i).reduce((n, b) => n + occurrences(b, hit.match, Infinity), 0) + occurrences(block, hit.match, hit.start)
            hits.push({ kind: 'text', snippet: hit.snippet, match: hit.match, nth })
          }
        })
        feet.forEach((text, nth) => { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'footnote', snippet: hit.snippet, match: hit.match, nth }) })
        for (const [noteId, text] of notes) { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'note', snippet: hit.snippet, match: hit.match, nth: 0, noteId }) }
        if (hits.length) results.push({ documentId: row.id, projectId: row.project_id, title: row.title, projectTitle: row.project_title, hits })
        if (results.length >= 50) break
      }
      return results
    },
  }
}

module.exports = { libraryMethods }
