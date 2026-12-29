// A manual scan only. Deleted items, old page revisions and local database
// snapshots still depend on the same image files as the live library.
const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { assetPath, checkedPath } = require('./paths.cjs')
const UUID = /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/ig

function collect(db, used) {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name))
  const columns = [
    ['assets', 'id', 'WHERE in_reference != 0'], ['documents', 'content'], ['revisions', 'content'],
    ['boards', 'data'], ['drafts', 'fragment'], ['characters', 'portrait_asset_id'],
    ['characters', 'fields'], ['external_links', 'snapshot'],
  ]
  if (db.prepare('PRAGMA table_info(projects)').all().some(c => c.name === 'cover_asset_id')) {
    columns.push(['projects', 'cover_asset_id'])
  }
  for (const [table, column, clause = ''] of columns) {
    if (!tables.has(table)) continue
    for (const row of db.prepare('SELECT ' + column + ' AS value FROM ' + table + ' ' + clause).iterate()) {
      for (const id of row.value?.match(UUID) || []) used.add(id.toLowerCase())
    }
  }
}

function unusedMethods({ root, db, now, run, tx }) {
  function unusedAssets() {
    const used = new Set()
    collect(db, used)
    const dir = checkedPath(root, 'backups')
    if (fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir).filter(f => f.endsWith('.sqlite'))) {
        const copy = new DatabaseSync(checkedPath(dir, name), { readOnly: true })
        try { collect(copy, used) } finally { copy.close() }
      }
    }
    const cutoff = new Date(now() - 86400000).toISOString()
    const candidates = []
    const counts = new Map()
    for (const { file } of db.prepare('SELECT file FROM assets').iterate()) {
      const key = assetPath(root, file).toLowerCase()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    for (const { id, file, project_id } of db.prepare(
      'SELECT id, file, project_id FROM assets WHERE in_reference=0 AND created_at < ?'
    ).iterate(cutoff)) {
      if (id.length !== 36 || !id.match(UUID) || used.has(id.toLowerCase())) continue
      const full = assetPath(root, file)
      if (counts.get(full.toLowerCase()) !== 1) continue
      if (path.basename(full, path.extname(full)) !== id || path.basename(path.dirname(full)) !== project_id) continue
      const info = fs.statSync(full, { throwIfNoEntry: false })
      if (info?.isFile()) candidates.push({ id, file, bytes: info.size })
    }
    return candidates
  }
  function cleanUnused(approved) {
    const ids = new Set(approved.map(item => item.id))
    const files = tx(() => {
      const files = unusedAssets().filter(item => ids.has(item.id))
      for (const { id } of files) run('DELETE FROM assets WHERE id=?', id)
      return files
    })
    for (const { file } of files) fs.unlinkSync(assetPath(root, file))
    return files.length
  }
  return { unusedAssets, cleanUnused }
}

module.exports = { unusedMethods }
