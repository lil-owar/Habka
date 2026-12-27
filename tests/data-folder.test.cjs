const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { chooseDataFolder } = require('../electron/data-folder.cjs')

test('Habka keeps the existing library and respects an explicit data folder', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'habka-profile-'))
  const previous = process.env.MIHBAR_DATA
  t.after(() => {
    if (previous === undefined) delete process.env.MIHBAR_DATA
    else process.env.MIHBAR_DATA = previous
    fs.rmSync(root, { recursive: true, force: true })
  })
  delete process.env.MIHBAR_DATA
  function selected() {
    const paths = { appData: root, userData: path.join(root, 'Habka') }
    chooseDataFolder({ getPath: key => paths[key], setPath: (key, value) => { paths[key] = value } })
    return paths.userData
  }
  assert.equal(selected(), path.join(root, 'Nibras'))
  for (const name of ['Mihbar', 'Nibras']) {
    const dir = path.join(root, name, 'library')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'library.sqlite'), '')
    assert.equal(selected(), path.join(root, name))
  }
  process.env.MIHBAR_DATA = path.join(root, 'custom')
  assert.equal(selected(), process.env.MIHBAR_DATA)
})
