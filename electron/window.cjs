// The one window: spelling, links, and holding it open until everything is saved.
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('node:path')
const { trustedSender } = require('./trusted-ipc.cjs')
const { say } = require('./say.cjs')

function createWindow({ devUrl, icon }) {
  let mayClose = false
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 820, minHeight: 560, backgroundColor: '#F8F5EF', title: 'Habka', icon,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.on('enter-full-screen', () => win.webContents.send('fullscreen-changed', true))
  win.on('leave-full-screen', () => win.webContents.send('fullscreen-changed', false))
  // Chromium checks spelling; the menu itself is drawn by the app.
  win.webContents.on('context-menu', (_e, p) => win.webContents.send('context-menu', {
    x: p.x, y: p.y, misspelled: p.misspelledWord, suggestions: p.dictionarySuggestions.slice(0, 6), editable: p.isEditable,
    canCut: p.editFlags.canCut, canCopy: p.editFlags.canCopy, canPaste: p.editFlags.canPaste,
  }))
  const session = win.webContents.session
  if (process.platform !== 'darwin') { // macOS chooses languages itself
    try {
      const wanted = ['en-US', ...app.getPreferredSystemLanguages(), 'ar']
      session.setSpellCheckerLanguages([...new Set(wanted.filter((l) => session.availableSpellCheckerLanguages.includes(l)))])
    } catch (error) { console.error('Spell checker languages', error) }
  }
  win.webContents.on('will-navigate', (e) => { if (!devUrl || new URL(e.url).origin !== new URL(devUrl).origin) e.preventDefault() })
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // Hold the window open until the last words are on disk.
  let closing = false
  win.on('close', (event) => {
    if (mayClose) return
    event.preventDefault()
    if (closing) return
    closing = true
    const finish = async (ok) => {
      clearTimeout(timeout)
      ipcMain.removeListener('flushed', onFlushed)
      if (!ok) {
        const { response } = await dialog.showMessageBox(win, {
          type: 'warning', buttons: [say('Keep the app open', 'اترك البرنامج مفتوحاً'), say('Quit anyway', 'أغلق على أي حال')], defaultId: 0, cancelId: 0,
          message: say('Your latest changes could not be saved.', 'تعذّر حفظ آخر تعديلاتك.'),
        })
        if (response === 0) { closing = false; return }
      }
      mayClose = true
      win.close()
    }
    const onFlushed = (event, ok) => { if (trustedSender(event, win, devUrl)) finish(ok === true) }
    const timeout = setTimeout(() => finish(false), 5000)
    ipcMain.on('flushed', onFlushed)
    win.webContents.send('flush')
  })

  // Lets an update restart the app once the page has already saved.
  return { win, allowClose: () => { mayClose = true } }
}

module.exports = { createWindow }
