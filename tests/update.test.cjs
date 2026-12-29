// The update flow, with Electron and the updater replaced by stand-ins.
const test = require('node:test')
const assert = require('node:assert')
const Module = require('node:module')
const { EventEmitter } = require('node:events')

test('nothing downloads or installs until the writer asks', async (t) => {
  const handlers = {}, seen = [], calls = []
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: async () => calls.push('check'),
    downloadUpdate: async () => calls.push('download'),
    quitAndInstall: (silent, reopen) => calls.push(`install ${silent} ${reopen}`),
  })
  const stand = {
    electron: { app: { isPackaged: true, getVersion: () => '1.0.0' }, ipcMain: { handle: (name, fn) => { handlers[name] = fn } } },
    'electron-updater': { autoUpdater: updater },
  }
  const load = Module._load, platform = process.platform
  t.mock.method(Module, '_load', function (name, ...rest) { return stand[name] ?? load.call(this, name, ...rest) })
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  Object.defineProperty(process, 'platform', { value: 'win32' })
  t.after(() => Object.defineProperty(process, 'platform', { value: platform }))

  const { setupUpdates } = require('../electron/update.cjs')
  const win = { isDestroyed: () => false, webContents: { send: (_channel, s) => seen.push(s) } }
  setupUpdates(() => win, () => calls.push('allow close'), stand.electron.ipcMain)
  assert.strictEqual(updater.autoDownload, false)
  assert.strictEqual(updater.autoInstallOnAppQuit, false)

  handlers['update:download']()
  handlers['update:install']()
  assert.deepStrictEqual(calls, [])

  updater.emit('update-available', { version: '1.1.0', releaseNotes: '<h2>New</h2>\n<ul>\n<li><strong>Popup</strong> &amp; notes</li>\n</ul><hr><p>Download by hand</p>' })
  assert.strictEqual(seen.at(-1).notes, 'New\n• Popup & notes')
  assert.deepStrictEqual(calls, [])
  handlers['update:download']()
  updater.emit('download-progress', { percent: 41.7 })
  assert.strictEqual(seen.at(-1).percent, 41)
  updater.emit('update-downloaded', { version: '1.1.0' })
  handlers['update:install']()
  assert.deepStrictEqual(calls, ['download', 'allow close', 'install false true'])
})
