// A full backup is an ordinary folder: the database, every picture and a small
// manifest. It can be copied to a USB stick and read without this app.
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')
const { assetPath, checkedPath } = require('./paths.cjs')
const { MIGRATIONS } = require('./migrations.cjs')

const MANIFEST = 'nibras-backup.json'
const AUTO = /^((?:Nibras|Habka) auto backup \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2})(?: \((\d+)\))?$/
const AUTO_KEPT = 5

const pad = (n) => String(n).padStart(2, '0')
const folderName = (at, auto) =>
  `${auto ? 'Habka' : 'Nibras'} ${auto ? 'auto ' : ''}backup ${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`

const isInside = (parent, child) => {
  const relative = path.relative(path.resolve(parent), path.resolve(child))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function digest(file) {
  const info = fs.statSync(file, { throwIfNoEntry: false })
  if (!info?.isFile() || !info.size) throw new Error('A backup attachment is missing or empty')
  const fd = fs.openSync(file, 'r')
  const hash = createHash('sha256')
  try {
    const block = Buffer.allocUnsafe(Math.min(1024 * 1024, info.size))
    let n
    while ((n = fs.readSync(fd, block, 0, block.length, null))) hash.update(block.subarray(0, n))
  } finally { fs.closeSync(fd) }
  return info.size + ':' + hash.digest('hex')
}

// Only copy regular files named in the database, never siblings, links or temporary imports.
function checkAssets(db, folder, expected, destination) {
  const hashes = Object.create(null)
  if (destination) fs.mkdirSync(path.join(destination, 'assets'), { recursive: true })
  for (const { file } of db.prepare('SELECT file FROM assets').iterate()) {
    const source = assetPath(folder, file)
    const value = hashes[file] = digest(source)
    if (expected && expected[file] !== value) throw new Error('A backup attachment is damaged')
    if (destination) {
      const target = assetPath(destination, file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL)
      if (digest(target) !== value) throw new Error('A backup attachment is damaged')
    }
  }
  if (expected && Object.keys(hashes).length !== Object.keys(expected).length) throw new Error('Backup attachment list changed')
  return hashes
}

// This identity belongs to a local library, not to a copy restored on another device.
function owner(root) {
  const file = checkedPath(root, 'backup-owner')
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomUUID(), { flag: 'wx' })
  const id = fs.readFileSync(file, 'utf8')
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid backup identity')
  return id
}

function automatic(parent, id) {
  const entries = []
  for (const name of fs.existsSync(parent) ? fs.readdirSync(parent) : []) {
    if (!AUTO.test(name)) continue
    try {
      const folder = checkedPath(parent, name)
      const info = JSON.parse(fs.readFileSync(checkedPath(folder, MANIFEST), 'utf8'))
      if (info.app !== 'Nibras' || (id && (info.owner !== id || info.name !== name))) continue
      const time = Date.parse(info.createdAt)
      if (Number.isFinite(time)) entries.push({ folder, time, name })
    } catch { /* ignore incomplete, unrelated or unrecognized folders */ }
  }
  return entries.sort((a, b) => a.time - b.time || a.name.localeCompare(b.name, 'en', { numeric: true }))
}

function fullBackupMethods({ db, root, now, get }) {
  return {
    lastAutoBackup: parent => lastAutoBackup(parent, owner(root)),
    // Written under a temporary name, so a half-finished copy is never mistaken for a backup.
    createFullBackup(parent, { auto = false } = {}) {
      if (isInside(root, parent)) throw new Error('Choose a folder outside the library itself')
      if (!fs.existsSync(parent)) throw new Error('That folder is not available')
      if (isInside(fs.realpathSync(root), fs.realpathSync(parent))) throw new Error('Choose a folder outside the library itself')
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
      const partial = fs.mkdtempSync(target + '.partial-')
      try {
        const copy = path.join(partial, 'library.sqlite')
        db.prepare('VACUUM INTO ?').run(copy)
        const attachments = checkAssets(db, root, null, partial)
        const manifest = {
          app: 'Nibras', format: 2, database: digest(copy), attachments,
          ...(auto ? { owner: owner(root), name: path.basename(target) } : {}),
          createdAt: at.toISOString(), schema: MIGRATIONS.length,
          projects: get('SELECT COUNT(*) AS n FROM projects WHERE deleted_at IS NULL').n,
          pages: get("SELECT COUNT(*) AS n FROM documents WHERE kind='document' AND deleted_at IS NULL").n,
        }
        fs.writeFileSync(path.join(partial, MANIFEST), JSON.stringify(manifest, null, 2))
        fs.renameSync(partial, target)
        if (auto) {
          const old = automatic(parent, manifest.owner).slice(0, -AUTO_KEPT)
          for (const entry of old) {
            if (entry.folder !== target) fs.rmSync(entry.folder, { recursive: true, force: true })
          }
        }
        return { path: target, ...manifest }
      } catch (error) {
        fs.rmSync(partial, { recursive: true, force: true })
        throw error
      }
    },
  }
}

// When the newest automatic backup in a folder was made (0 if there is none).
function lastAutoBackup(parent, id) {
  return automatic(parent, id).at(-1)?.time ?? 0
}

// Throws unless the folder holds a complete backup this version can open.
function inspectBackup(folder) {
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(checkedPath(folder, MANIFEST), 'utf8')) } catch { throw new Error('This folder is not a Habka backup') }
  const file = checkedPath(folder, 'library.sqlite')
  if (manifest.app !== 'Nibras' || !fs.existsSync(file)) throw new Error('This folder is not a Habka backup')
  if (manifest.format !== undefined && manifest.format !== 2) throw new Error('Unknown backup format')
  if (manifest.format === 2 && (!manifest.attachments || digest(file) !== manifest.database)) throw new Error('This backup is damaged')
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
      checkAssets(db, folder, manifest.attachments)
    } finally { db.close() }
  } finally { fs.rmSync(temp, { recursive: true, force: true }) }
  return { folder, verified: manifest.format === 2, createdAt: manifest.createdAt, projects: manifest.projects, pages: manifest.pages }
}

// Swaps the library for a backup. The store must be closed first. The library
// being replaced is kept beside it and never deleted by the app.
function restoreLibrary(root, folder, at = new Date()) {
  inspectBackup(folder)
  const manifest = JSON.parse(fs.readFileSync(checkedPath(folder, MANIFEST), 'utf8'))
  const staging = fs.mkdtempSync(root + '-restoring-')
  const kept = root + '-before-restore-' + at.toISOString().replace(/[:.]/g, '-')
  try {
    const copy = path.join(staging, 'library.sqlite')
    fs.copyFileSync(checkedPath(folder, 'library.sqlite'), copy)
    if (manifest.database && digest(copy) !== manifest.database) throw new Error('This backup is damaged')
    const staged = new DatabaseSync(copy, { readOnly: true })
    try { checkAssets(staged, folder, manifest.attachments, staging) } finally { staged.close() }
    const ui = path.join(root, 'ui.json')
    if (fs.existsSync(ui)) {
      const settings = JSON.parse(fs.readFileSync(ui, 'utf8'))
      fs.writeFileSync(path.join(staging, 'ui.json'), JSON.stringify({ ...settings, trashDays: 0 }))
    }
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true })
    throw error
  }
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
