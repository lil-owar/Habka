const { app, BrowserWindow, ipcMain, protocol, dialog, shell, net, Menu } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { openStore } = require('./store.cjs')
const { setupUpdates } = require('./update.cjs')
const { buildHtml, buildDocx } = require('./export.cjs')

protocol.registerSchemesAsPrivileged([{ scheme: 'mihbar-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

if (process.env.MIHBAR_DATA) app.setPath('userData', process.env.MIHBAR_DATA)
else {
  // The app used to be called Mihbar. Writing done then stays where it is and keeps being used.
  const old = path.join(app.getPath('appData'), 'Mihbar')
  const has = (dir) => fs.existsSync(path.join(dir, 'library', 'library.sqlite'))
  if (has(old) && !has(app.getPath('userData'))) app.setPath('userData', old)
}
const ICON = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
app.setAppUserModelId('Nibras')
if (!app.requestSingleInstanceLock()) app.quit()

let store, win, dataRoot
const devUrl = process.env.MIHBAR_DEV_URL // set only by `npm run dev`
let mayClose = false

// UI preferences live apart from written content. Losing them is harmless.
const uiFile = () => path.join(dataRoot, 'ui.json')
function readUi() {
  try { return JSON.parse(fs.readFileSync(uiFile(), 'utf8')) } catch { return {} }
}
function writeUi(ui) {
  fs.writeFileSync(`${uiFile()}.tmp`, JSON.stringify(ui, null, 2))
  fs.renameSync(`${uiFile()}.tmp`, uiFile())
}

async function renderPdf(html, setup) {
  const temp = path.join(app.getPath('temp'), `mihbar-export-${process.pid}.html`)
  fs.writeFileSync(temp, html)
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    await page.loadFile(temp)
    const inch = (mm) => mm / 25.4
    const [width, height] = setup.landscape ? [setup.height, setup.width] : [setup.width, setup.height]
    return await page.webContents.printToPDF({
      pageSize: { width: inch(width), height: inch(height) }, printBackground: true,
      margins: { top: inch(setup.marginY), bottom: inch(setup.marginY), left: inch(setup.marginX), right: inch(setup.marginX) },
      displayHeaderFooter: !!setup.numbers, headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;text-align:center;font:9px serif;color:#555"><span class="pageNumber"></span></div>',
    })
  } finally {
    page.destroy()
    fs.rmSync(temp, { force: true })
  }
}

const A4 = { width: 210, height: 297, marginX: 23, marginY: 23 }
async function exportDocument({ id, format, bodyHtml, font, paragraphStyle, page = A4 }) {
  const doc = store.getDocument(id)
  const safe = doc.title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Untitled'
  let target = process.env.MIHBAR_EXPORT_DIR && path.join(process.env.MIHBAR_EXPORT_DIR, `${safe}.${format}`)
  if (!target) {
    const picked = await dialog.showSaveDialog(win, { defaultPath: `${safe}.${format}`, filters: [{ name: format.toUpperCase(), extensions: [format] }] })
    if (picked.canceled) return null
    target = picked.filePath
  }
  let data
  if (format === 'docx') data = await buildDocx({ title: doc.title, content: doc.content, font, store, page })
  else {
    const html = buildHtml({ title: doc.title, bodyHtml, font, paragraphStyle, store })
    data = format === 'pdf' ? await renderPdf(html, page) : html
  }
  fs.writeFileSync(target, data)
  return target
}

const METHODS = [
  'listProjects', 'home', 'setProjectCover', 'trash', 'restoreFromTrash', 'placeDocument', 'search', 'listBoards', 'createBoard', 'getBoard', 'saveBoard', 'deleteBoard', 'restoreBoard', 'addSnippet', 'listSnippets', 'removeSnippet', 'createProject', 'renameProject', 'deleteProject', 'restoreProject', 'listDeletedProjects',
  'listDocuments', 'listDeletedDocuments', 'getDocument', 'createDocument', 'saveDocument', 'duplicateDocument',
  'moveDocument', 'setParent', 'deleteDocument', 'restoreDocuments', 'importAsset', 'listReferences', 'updateReference',
]

function createWindow() {
  mayClose = false
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 820, minHeight: 560, backgroundColor: '#F8F5EF', title: 'Nibras', icon: ICON,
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
  win.webContents.on('will-navigate', (e) => { if (!devUrl || !e.url.startsWith(devUrl)) e.preventDefault() })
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
          type: 'warning', buttons: ['Keep the app open', 'Quit anyway'], defaultId: 0, cancelId: 0,
          message: 'Your latest changes could not be saved.',
        })
        if (response === 0) { closing = false; return }
      }
      mayClose = true
      win.close()
    }
    const onFlushed = (_e, ok) => finish(ok)
    const timeout = setTimeout(() => finish(false), 5000)
    ipcMain.once('flushed', onFlushed)
    win.webContents.send('flush')
  })
}

app.whenReady().then(() => {
  dataRoot = path.join(app.getPath('userData'), 'library')
  try {
    store = openStore(dataRoot)
  } catch (error) {
    dialog.showErrorBox('Nibras could not open your library', `${error.message}\n\n${dataRoot}`)
    return app.exit(1)
  }
  try { store.backup() } catch (error) { console.error('Backup failed', error) }

  protocol.handle('mihbar-asset', (request) => {
    const asset = store.getAsset(new URL(request.url).pathname.slice(1))
    return asset ? net.fetch(pathToFileURL(asset.path).toString()) : new Response('', { status: 404 })
  })

  for (const name of METHODS) ipcMain.handle(`store:${name}`, (_e, ...args) => store[name](...args))
  ipcMain.handle('ui:read', readUi)
  ipcMain.handle('ui:write', (_e, ui) => writeUi(ui))
  ipcMain.handle('export', (_e, request) => exportDocument(request))
  ipcMain.handle('fullScreen', (_e, on) => win.setFullScreen(on ?? !win.isFullScreen()))
  ipcMain.handle('spellLanguages', () => process.platform === 'darwin' ? [] : win.webContents.session.getSpellCheckerLanguages())
  ipcMain.handle('edit', (_e, action, value) => {
    const contents = win.webContents
    if (['cut', 'copy', 'paste', 'selectAll'].includes(action)) contents[action]()
    else if (action === 'replace') contents.replaceMisspelling(value)
    else if (action === 'learn') contents.session.addWordToSpellCheckerDictionary(value)
  })

  // The standard roles keep copy, paste and quit working on every platform.
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  if (process.platform === 'darwin') app.dock.setIcon(ICON)
  createWindow()
  setupUpdates(() => win, () => { mayClose = true })
  // The dev script asks for a normal close, so pending words are saved first.
  if (devUrl) process.on('message', (m) => { if (m === 'restart') { win.close(); app.once('window-all-closed', () => app.quit()) } })
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow())
  app.on('second-instance', () => { if (win && !win.isDestroyed()) { win.restore(); win.focus() } })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('quit', () => store?.close())
