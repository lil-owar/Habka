// Checks GitHub Releases, downloads quietly, and installs when the writer says so.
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
    updater.on('checking-for-update', () => report({ state: 'checking' }))
    updater.on('update-not-available', () => report({ state: 'current' }))
    updater.on('update-available', (i) => report({ state: 'downloading', next: i.version }))
    updater.on('update-downloaded', (i) => report({ state: 'ready', next: i.version }))
    updater.on('error', (e) => { console.error('Update', e); report({ state: 'error' }) })
  }
  const check = () => { if (supported && !['checking', 'downloading', 'ready'].includes(status.state)) updater.checkForUpdates().catch(() => {}) }

  ipcMain.handle('update:status', () => status)
  ipcMain.handle('update:check', check)
  // The page has already saved everything by the time this is called.
  ipcMain.handle('update:install', () => {
    if (status.state !== 'ready') return
    beforeInstall()
    updater.quitAndInstall(true, true)
  })
  setTimeout(check, 4000)
  setInterval(check, 4 * 60 * 60 * 1000).unref?.()
}

module.exports = { setupUpdates }
