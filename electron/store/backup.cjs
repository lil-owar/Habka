// Dated copies of the database.
const fs = require('node:fs')
const path = require('node:path')

function backupMethods({ stamp, root, db }) {
  return {
    // One consistent copy of the database per day, newest 14 kept.
    backup() {
      const dir = path.join(root, 'backups')
      fs.mkdirSync(dir, { recursive: true })
      const target = path.join(dir, `library-${stamp().slice(0, 10)}.sqlite`)
      if (!fs.existsSync(target)) {
        fs.rmSync(`${target}.tmp`, { force: true })
        db.prepare('VACUUM INTO ?').run(`${target}.tmp`)
        fs.renameSync(`${target}.tmp`, target)
      }
      const old = fs.readdirSync(dir).filter((f) => f.startsWith('library-') && f.endsWith('.sqlite')).sort().slice(0, -14)
      for (const f of old) fs.rmSync(path.join(dir, f))
    },
  }
}

module.exports = { backupMethods }
