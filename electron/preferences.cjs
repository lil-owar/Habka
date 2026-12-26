// UI preferences live apart from written content. Losing them is harmless.
const fs = require('node:fs')
const path = require('node:path')

function preferences(dataRoot) {
  const file = path.join(dataRoot, 'ui.json')
  return {
    read() {
      try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return {} }
    },
    write(ui) {
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(ui, null, 2))
      fs.renameSync(`${file}.tmp`, file)
    },
  }
}

module.exports = { preferences }
