// Pages and sections: reading, saving and ordering.
const { randomUUID } = require('node:crypto')
const { countText } = require('./text.cjs')
const { docMeta, showSection } = require('./shared.cjs')

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] }
const SNAPSHOT_EVERY_MS = 10 * 60 * 1000
const SNAPSHOTS_KEPT = 40

function liveDocument(get, id) {
  const row = get('SELECT * FROM documents WHERE id=?', id)
  if (!row) throw new Error('Document not found')
  return row
}

function documentsMethods({ tx, get, all, run, stamp, now, api }) {
  const liveDoc = (id) => liveDocument(get, id)
  const nextPosition = (projectId, area, parentId) =>
    get('SELECT COALESCE(MAX(position),0)+1 AS p FROM documents WHERE project_id=? AND area=? AND parent_id IS ?', projectId, area, parentId).p

  return {
    listDocuments: (projectId) =>
      all('SELECT * FROM documents WHERE project_id=? AND deleted_at IS NULL ORDER BY position', projectId).map(docMeta),

    listDeletedDocuments: (projectId) =>
      all('SELECT * FROM documents WHERE project_id=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC', projectId).map(docMeta),

    getDocument(id) {
      const row = liveDoc(id)
      return { ...docMeta(row), content: JSON.parse(row.content) }
    },

    createDocument({ projectId, area = 'manuscript', parentId = null, kind = 'document', title, docType, content = EMPTY_DOC }) {
      const id = randomUUID(), at = stamp()
      const { words, chars } = countText(content)
      run(`INSERT INTO documents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`,
        id, projectId, parentId, kind, area,
        title ?? (kind === 'section' ? 'New Section' : 'Untitled'),
        docType ?? { manuscript: 'Chapter', notes: 'Note', research: 'Research' }[area],
        'Draft', JSON.stringify(content), words, chars, nextPosition(projectId, area, parentId), at, at)
      showSection(get, run, projectId, area)
      return docMeta(liveDoc(id))
    },

    // The single write path for editing. Only the supplied fields change.
    saveDocument(id, patch) {
      return tx(() => {
        const row = liveDoc(id)
        if (patch.expectedUpdate && patch.expectedUpdate !== row.updated_at) throw Error('Page changed during sync')
        const content = patch.content === undefined ? row.content : JSON.stringify(patch.content)
        if (patch.content !== undefined && patch.content?.type !== 'doc') throw new Error('Refusing to save invalid content')
        const title = patch.title ?? row.title
        if (content !== row.content) {
          const last = get('SELECT created_at FROM revisions WHERE document_id=? ORDER BY created_at DESC LIMIT 1', id)
          if (!last || now() - new Date(last.created_at) >= SNAPSHOT_EVERY_MS) {
            run('INSERT INTO revisions VALUES (?,?,?,?,?)', randomUUID(), id, row.title, row.content, stamp())
            run(`DELETE FROM revisions WHERE document_id=? AND id NOT IN
                 (SELECT id FROM revisions WHERE document_id=? ORDER BY created_at DESC LIMIT ${SNAPSHOTS_KEPT})`, id, id)
          }
        }
        const { words, chars } = countText(JSON.parse(content))
        run(`UPDATE documents SET title=?, content=?, doc_type=?, status=?, word_count=?, char_count=?, updated_at=? WHERE id=?`,
          title, content, patch.docType ?? row.doc_type, patch.status ?? row.status, words, chars, stamp(), id)
        return docMeta(liveDoc(id))
      })
    },

    duplicateDocument(id, title) {
      const row = liveDoc(id)
      return api.createDocument({
        projectId: row.project_id, area: row.area, parentId: row.parent_id,
        title: title || `${row.title} (new draft)`, docType: row.doc_type, content: JSON.parse(row.content),
      })
    },

    // Swap with the previous (-1) or next (+1) sibling.
    moveDocument(id, direction) {
      tx(() => {
        const row = liveDoc(id)
        const siblings = all('SELECT id FROM documents WHERE project_id=? AND area=? AND parent_id IS ? AND deleted_at IS NULL ORDER BY position',
          row.project_id, row.area, row.parent_id).map((s) => s.id)
        const i = siblings.indexOf(id), j = i + direction
        if (j < 0 || j >= siblings.length) return
        ;[siblings[i], siblings[j]] = [siblings[j], siblings[i]]
        siblings.forEach((sid, n) => run('UPDATE documents SET position=? WHERE id=?', n + 1, sid))
      })
    },

    // Drag and drop. Dropping on a page takes its place; dropping a page on a
    // section files it inside; a null target sends it to the end of the list.
    placeDocument(id, targetId) {
      tx(() => {
        const row = liveDoc(id)
        const target = targetId ? liveDoc(targetId) : null
        if (target && (target.id === id || target.project_id !== row.project_id || target.area !== row.area)) return
        const into = target && target.kind === 'section' && row.kind === 'document'
        const parent = !target ? null : into ? target.id : target.parent_id
        if (row.kind === 'section' && parent) return
        const siblings = all('SELECT id FROM documents WHERE project_id=? AND area=? AND parent_id IS ? AND deleted_at IS NULL ORDER BY position',
          row.project_id, row.area, parent).map((s) => s.id)
        const from = siblings.indexOf(id), to = siblings.indexOf(targetId)
        const order = siblings.filter((s) => s !== id)
        if (into || !target) order.push(id)
        else order.splice(order.indexOf(targetId) + (from !== -1 && from < to ? 1 : 0), 0, id)
        run('UPDATE documents SET parent_id=? WHERE id=?', parent, id)
        order.forEach((sid, n) => run('UPDATE documents SET position=? WHERE id=?', n + 1, sid))
      })
    },

    setParent(id, parentId) {
      const row = liveDoc(id)
      if (row.kind !== 'document') throw new Error('Sections cannot be nested')
      if (parentId) {
        const parent = liveDoc(parentId)
        if (parent.kind !== 'section' || parent.project_id !== row.project_id || parent.area !== row.area) throw new Error('Invalid section')
      }
      run('UPDATE documents SET parent_id=?, position=? WHERE id=?', parentId, nextPosition(row.project_id, row.area, parentId), id)
    },
  }
}

module.exports = { documentsMethods, liveDocument, SNAPSHOTS_KEPT }
