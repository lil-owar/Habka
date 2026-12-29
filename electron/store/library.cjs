// Whole-library reads: the Home screen and search.
const { plainText, fold, findIn, searchable, occurrences } = require('./text.cjs')
const { docMeta } = require('./shared.cjs')
const { characterMeta, FIELDS } = require('./characters.cjs')

function libraryMethods({ get, all }) {
  return {
    // Everything the Home screen shows, in one read.
    home(lastDocumentId) {
      const projects = all(`SELECT p.id, p.title, p.cover_asset_id AS coverId, p.cover_style AS coverStyle,
          info.book_type AS bookType, info.genres,
          s.group_id AS groupId, COALESCE(s.pinned,0) AS pinned, s.opened_at AS openedAt,
          COUNT(d.id) AS pages,
          COALESCE(SUM(CASE WHEN d.area='manuscript' THEN d.word_count ELSE 0 END),0) AS words,
          MAX(p.updated_at, COALESCE(MAX(d.updated_at), p.updated_at)) AS updatedAt
        FROM projects p LEFT JOIN project_details info ON info.project_id=p.id LEFT JOIN shelf s ON s.project_id=p.id LEFT JOIN documents d ON d.project_id=p.id AND d.kind='document' AND d.deleted_at IS NULL
        WHERE p.deleted_at IS NULL GROUP BY p.id ORDER BY updatedAt DESC`)
      const live = `SELECT d.*, p.title AS project_title FROM documents d JOIN projects p ON p.id=d.project_id
        WHERE d.kind='document' AND d.deleted_at IS NULL AND p.deleted_at IS NULL`
      const withProject = (r) => ({ ...docMeta(r), projectTitle: r.project_title })
      const recent = all(`${live} ORDER BY d.updated_at DESC LIMIT 7`)
      const last = (lastDocumentId && get(`${live} AND d.id=?`, lastDocumentId)) || recent[0]
      const excerpt = last && plainText(JSON.parse(last.content)).join('').split('\n').map((l) => l.trim()).filter(Boolean).pop()
      return {
        projects: projects.map(p => ({ ...p, bookType: p.bookType ?? '', genres: JSON.parse(p.genres ?? '[]') })),
        groups: all('SELECT id, name FROM project_groups ORDER BY name COLLATE NOCASE'),
        resume: last ? { ...withProject(last), excerpt: [...(excerpt || '')].slice(-240).join('') } : null,
        recent: recent.filter((r) => r.id !== last?.id).slice(0, 6).map(withProject),
      }
    },

    search(query, limit = 50) {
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
        for (const [i, block] of blocks.entries()) {
          if (hits.length >= 6) break
          for (const hit of findIn(block, needle)) {
            if (hits.length >= 6) break
            const nth = blocks.slice(0, i).reduce((n, b) => n + occurrences(b, hit.match, Infinity), 0) + occurrences(block, hit.match, hit.start)
            hits.push({ kind: 'text', snippet: hit.snippet, match: hit.match, nth })
          }
        }
        feet.forEach((text, nth) => { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'footnote', snippet: hit.snippet, match: hit.match, nth }) })
        for (const [noteId, text] of notes) { const hit = findIn(text, needle)[0]; if (hit) hits.push({ kind: 'note', snippet: hit.snippet, match: hit.match, nth: 0, noteId }) }
        if (hits.length) results.push({ kind: row.area, documentId: row.id, projectId: row.project_id, title: row.title, projectTitle: row.project_title, hits })
        if (results.length >= limit) break
      }

      const people = all(`SELECT c.*, p.title AS project_title FROM characters c JOIN projects p ON p.id=c.project_id
        WHERE c.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY c.updated_at DESC`)
      let found = 0
      for (const row of people) {
        const person = characterMeta(row)
        const hits = []
        const name = findIn(person.name, needle)[0]
        if (name) hits.push({ kind: 'title', snippet: person.name, match: name.match, nth: 0 })
        const parts = [['alias', person.alias], ['role', person.role], ['summary', person.summary],
          ...FIELDS.map((key) => [key, person.fields[key]]), ...person.tags.map((tag) => ['tags', tag])]
        for (const [field, value] of parts) {
          const hit = findIn(value || '', needle)[0]
          if (hit && hits.length < 4) hits.push({ kind: 'field', field, snippet: hit.snippet, match: hit.match, nth: 0 })
        }
        if (hits.length) {
          results.push({ kind: 'character', documentId: row.id, projectId: row.project_id, title: person.name, projectTitle: row.project_title, hits })
          if (++found >= limit) break
        }
      }
      return results
    },
  }
}

module.exports = { libraryMethods }
