// Opens the library file, brings its schema up to date and offers small query helpers.
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')
const { MIGRATIONS } = require('./migrations.cjs')

function openDatabase(root) {
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true })
  const db = new DatabaseSync(path.join(root, 'library.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;')

  const version = db.prepare('PRAGMA user_version').get().user_version
  if (version > MIGRATIONS.length) {
    db.close()
    throw new Error('This library was created by a newer version of the app.')
  }
  // Keep a copy of an existing library exactly as it was before changing it.
  if (version > 0 && version < MIGRATIONS.length) {
    fs.mkdirSync(path.join(root, 'backups'), { recursive: true })
    const copy = path.join(root, 'backups', `before-upgrade-v${version}.sqlite`)
    if (!fs.existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy)
  }
  for (let i = version; i < MIGRATIONS.length; i++) {
    tx(() => { db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version=${i + 1}`) })
  }

  function tx(fn) {
    // A phone mutation and its receipt share one outer transaction.
    if (db.isTransaction) return fn()
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  return { db, tx, get, all, run }
}

module.exports = { openDatabase }
