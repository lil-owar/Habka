// Start-up only: open the library, connect the pieces, show the window.
const { app, BrowserWindow, protocol, dialog, net, Menu } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { openStore } = require('./store/index.cjs')
const { chooseDataFolder } = require('./data-folder.cjs')
const { createWindow } = require('./window.cjs')
const { registerIpc } = require('./ipc.cjs')
const { setupBackups } = require('./backups.cjs')
const { preferences } = require('./preferences.cjs')
const { setupUpdates } = require('./update.cjs')
const { say } = require('./say.cjs')

protocol.registerSchemesAsPrivileged([{ scheme: 'mihbar-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

chooseDataFolder(app)
const ICON = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
app.setAppUserModelId('Nibras')
if (!app.requestSingleInstanceLock()) app.quit()

let store, current // current: the open window and its close control
const devUrl = process.env.MIHBAR_DEV_URL // set only by `npm run dev`
const getWindow = () => current?.win
const openWindow = () => { current = createWindow({ devUrl, icon: ICON }) }

app.whenReady().then(() => {
  const dataRoot = path.join(app.getPath('userData'), 'library')
  try {
    store = openStore(dataRoot)
  } catch (error) {
    dialog.showErrorBox(say('Habka could not open your library', 'تعذّر على حبكة فتح مكتبتك'), `${error.message}\n\n${dataRoot}`)
    return app.exit(1)
  }
  try { store.backup() } catch (error) { console.error('Backup failed', error) }

  protocol.handle('mihbar-asset', (request) => {
    const asset = store.getAsset(new URL(request.url).pathname.slice(1))
    return asset ? net.fetch(pathToFileURL(asset.path).toString()) : new Response('', { status: 404 })
  })

  require('electron').ipcMain.handle('sync:invitation', (event) => {
    if(event.sender!==getWindow()?.webContents||!require('../package.json').habkaPreview)return null
    const file=path.join(path.dirname(process.execPath),'Habka.invite')
    try {
      const fs=require('node:fs')
      if(fs.statSync(file).size>100)return null
      const code=fs.readFileSync(file,'utf8').trim()
      return /^[A-Za-z0-9+/]{43}=$/.test(code)?code:null
    }catch{return null}
  })
  registerIpc({ store, dataRoot, getWindow })

  // The standard roles keep copy, paste and quit working on every platform.
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  if (process.platform === 'darwin') app.dock.setIcon(ICON)
  openWindow()
  setupBackups({ store, dataRoot, preferences: preferences(dataRoot), getWindow, allowClose: () => current.allowClose() })
  setupUpdates(getWindow, () => current.allowClose())
  // The dev script asks for a normal close, so pending words are saved first.
  if (devUrl) process.on('message', (m) => { if (m === 'restart') { getWindow().close(); app.once('window-all-closed', () => app.quit()) } })
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && openWindow())
  app.on('second-instance', () => { const win = getWindow(); if (win && !win.isDestroyed()) { win.restore(); win.focus() } })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('quit', () => store?.close())
