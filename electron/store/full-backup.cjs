// A full backup is an ordinary folder: the database, every picture and a small
// manifest. It can be copied to a USB stick and read without this app.
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')
const { MIGRATIONS } = require('./migrations.cjs')

const MANIFEST = 'nibras-backup.json'
const AUTO = /^(Nibras auto backup \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2})(?: \((\d+)\))?$/
const AUTO_KEPT = 5

const pad = (n) => String(n).padStart(2, '0')
const folderName = (at, auto) =>
  `Nibras ${auto ? 'auto ' : ''}backup ${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`

const isInside = (parent, child) => {
  const relative = path.relative(path.resolve(parent), path.resolve(child))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function checkAssets(db, folder) {
  const base = path.join(folder, 'assets')
  for (const { file } of db.prepare('SELECT file FROM assets').iterate()) {
    const target = path.resolve(base, file)
    const info = isInside(base, target) && fs.statSync(target, { throwIfNoEntry: false })
    if (!info || !info.isFile() || !info.size) throw new Error('A backup attachment is missing or empty')
  }
}

function fullBackupMethods({ db, root, now, get }) {
  return {
    // Written under a temporary name, so a half-finished copy is never mistaken for a backup.
    createFullBackup(parent, { auto = false } = {}) {
      if (isInside(root, parent)) throw new Error('Choose a folder outside the library itself')
      if (!fs.existsSync(parent)) throw new Error('That folder is not available')
      const at = now()
      const name = folderName(at, auto)
      // Pruning can leave gaps. Keep suffixes increasing within each second.
      let last = 0
      for (const entry of fs.readdirSync(parent)) {
        if (entry === name) last = Math.max(last, 1)
        else if (entry.startsWith(name + ' (') && entry.endsWith(')')) {
          const suffix = Number(entry.slice(name.length + 2, -1))
          if (Number.isSafeInteger(suffix)) last = Math.max(last, suffix)
        }
      }
      const target = path.join(parent, last ? `${name} (${last + 1})` : name)
      const partial = `${target}.partial`
      fs.rmSync(partial, { recursive: true, force: true })
      fs.mkdirSync(partial)
      db.prepare('VACUUM INTO ?').run(path.join(partial, 'library.sqlite'))
      fs.cpSync(path.join(root, 'assets'), path.join(partial, 'assets'), { recursive: true })
      checkAssets(db, partial)
      const manifest = {
        app: 'Nibras', createdAt: at.toISOString(), schema: MIGRATIONS.length,
        projects: get('SELECT COUNT(*) AS n FROM projects WHERE deleted_at IS NULL').n,
        pages: get("SELECT COUNT(*) AS n FROM documents WHERE kind='document' AND deleted_at IS NULL").n,
      }
      fs.writeFileSync(path.join(partial, MANIFEST), JSON.stringify(manifest, null, 2))
      fs.renameSync(partial, target)
      if (auto) {
        const old = fs.readdirSync(parent).filter((f) => AUTO.test(f) && fs.existsSync(path.join(parent, f, MANIFEST)))
          .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).slice(0, -AUTO_KEPT)
        for (const f of old) fs.rmSync(path.join(parent, f), { recursive: true, force: true })
      }
      return { path: target, ...manifest }
    },
  }
}

// When the newest automatic backup in a folder was made (0 if there is none).
function lastAutoBackup(parent) {
  let latest = 0
  for (const f of fs.existsSync(parent) ? fs.readdirSync(parent) : []) {
    if (!AUTO.test(f)) continue
    try { latest = Math.max(latest, Date.parse(JSON.parse(fs.readFileSync(path.join(parent, f, MANIFEST), 'utf8')).createdAt) || 0) } catch { /* not a finished backup */ }
  }
  return latest
}

// Throws unless the folder holds a complete backup this version can open.
function inspectBackup(folder) {
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(path.join(folder, MANIFEST), 'utf8')) } catch { throw new Error('This folder is not a Habka backup') }
  const file = path.join(folder, 'library.sqlite')
  if (manifest.app !== 'Nibras' || !fs.existsSync(file)) throw new Error('This folder is not a Habka backup')
  // Checked on a throwaway copy, so the backup itself is never written to.
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'nibras-check-'))
  try {
    fs.copyFileSync(file, path.join(temp, 'library.sqlite'))
    const db = new DatabaseSync(path.join(temp, 'library.sqlite'))
    try {
      if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('This backup is damaged')
      const version = db.prepare('PRAGMA user_version').get().user_version
      if (version > MIGRATIONS.length) throw new Error('This backup was made by a newer version of Habka. Update the app first.')
      if (version < 1) throw new Error('This backup is damaged')
      checkAssets(db, folder)
    } finally { db.close() }
  } finally { fs.rmSync(temp, { recursive: true, force: true }) }
  return { folder, createdAt: manifest.createdAt, projects: manifest.projects, pages: manifest.pages }
}

// Swaps the library for a backup. The store must be closed first. The library
// being replaced is kept beside it and never deleted by the app.
function restoreLibrary(root, folder, at = new Date()) {
  inspectBackup(folder)
  const staging = `${root}-restoring`
  const kept = `${root}-before-restore-${at.toISOString().replace(/[:.]/g, '-')}`
  fs.rmSync(staging, { recursive: true, force: true })
  fs.mkdirSync(path.join(staging, 'assets'), { recursive: true })
  fs.copyFileSync(path.join(folder, 'library.sqlite'), path.join(staging, 'library.sqlite'))
  if (fs.existsSync(path.join(folder, 'assets'))) fs.cpSync(path.join(folder, 'assets'), path.join(staging, 'assets'), { recursive: true })
  const staged = new DatabaseSync(path.join(staging, 'library.sqlite'), { readOnly: true })
  try { checkAssets(staged, staging) } finally { staged.close() }
  if (fs.existsSync(path.join(root, 'ui.json'))) fs.copyFileSync(path.join(root, 'ui.json'), path.join(staging, 'ui.json'))
  fs.renameSync(root, kept)
  try {
    fs.renameSync(staging, root)
  } catch (error) {
    fs.renameSync(kept, root)
    throw error
  }
  return kept
}

module.exports = { fullBackupMethods, inspectBackup, restoreLibrary, lastAutoBackup }
