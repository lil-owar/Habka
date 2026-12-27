// Checks GitHub Releases. Nothing is downloaded or installed until the writer asks.
const { app, ipcMain } = require('electron')

// GitHub sends release notes as HTML. The page gets plain lines only, never markup.
// Anything after a horizontal rule is for people downloading by hand, so it is left out.
function plainNotes(notes) {
  const html = Array.isArray(notes) ? notes.map((n) => n.note || '').join('\n') : String(notes || '')
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
  return html.split(/<hr\b[^>]*>/i)[0]
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(h\d|p|ul|ol|div)>|<br[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, name) => entities[name])
    .split('\n').map((line) => line.trim()).filter(Boolean).join('\n')
}

// Only the installed Windows app can replace itself (macOS would need a signed build).
function setupUpdates(getWindow, beforeInstall) {
  const supported = !require('../package.json').habkaPreview && app.isPackaged && process.platform === 'win32'
  let status = { state: supported ? 'idle' : 'unsupported', version: app.getVersion() }
  let notes = '' // what is new in the version being offered
  const report = (next) => {
    status = { version: app.getVersion(), ...(next.next && notes ? { notes } : {}), ...next }
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send('update-status', status)
  }
  let updater
  if (supported) {
    updater = require('electron-updater').autoUpdater
    updater.autoDownload = false
    // Installing while quitting is invisible, and reopening in the middle of it goes wrong.
    updater.autoInstallOnAppQuit = false
    updater.on('checking-for-update', () => report({ state: 'checking' }))
    updater.on('update-not-available', () => report({ state: 'current' }))
    updater.on('update-available', (i) => {
      notes = plainNotes(i.releaseNotes)
      report({ state: 'available', next: i.version })
    })
    updater.on('download-progress', (p) => report({ state: 'downloading', next: status.next, percent: Math.floor(p.percent) }))
    updater.on('update-downloaded', (i) => report({ state: 'ready', next: i.version }))
    updater.on('error', (e) => { console.error('Update', e); report({ state: 'error' }) })
  }
  const check = () => { if (supported && !['checking', 'downloading', 'ready'].includes(status.state)) updater.checkForUpdates().catch(() => {}) }

  ipcMain.handle('update:status', () => status)
  ipcMain.handle('update:check', check)
  ipcMain.handle('update:download', () => {
    if (status.state !== 'available') return
    report({ state: 'downloading', next: status.next, percent: 0 })
    updater.downloadUpdate().catch(() => {}) // failures arrive as the 'error' event
  })
  // The page has already saved everything by the time this is called.
  ipcMain.handle('update:install', () => {
    if (status.state !== 'ready') return
    beforeInstall()
    // Not silent, so the installer shows its progress instead of leaving an empty screen.
    updater.quitAndInstall(false, true)
  })
  setTimeout(check, 4000)
  setInterval(check, 4 * 60 * 60 * 1000).unref?.()
}

module.exports = { setupUpdates, plainNotes }
