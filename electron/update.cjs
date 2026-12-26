// Checks GitHub Releases. Nothing is downloaded or installed until the writer asks.
const { app, ipcMain } = require('electron')

// Only the installed Windows app can replace itself (macOS would need a signed build).
function setupUpdates(getWindow, beforeInstall) {
  const supported = app.isPackaged && process.platform === 'win32'
  let status = { state: supported ? 'idle' : 'unsupported', version: app.getVersion() }
  const report = (next) => {
    status = { version: app.getVersion(), ...next }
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
    updater.on('update-available', (i) => report({ state: 'available', next: i.version }))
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

module.exports = { setupUpdates }
