// Every request the interface can make of the main process.
const { METHODS } = require('./store/methods.cjs')
const { preferences } = require('./preferences.cjs')
const { exportDocument } = require('./export-file.cjs')
const { openLink, openPdf, savePicture } = require('./open.cjs')

function registerIpc({ ipcMain, store, dataRoot, getWindow }) {
  const ui = preferences(dataRoot)
  ipcMain.on('store:methods', (event) => { event.returnValue = METHODS })
  const search = require('./search.cjs').createSearch(dataRoot)
  for (const name of METHODS.filter(name => name !== 'search')) ipcMain.handle(`store:${name}`, (_e, ...args) => store[name](...args))
  ipcMain.handle('store:search', (_e, query, limit) => search(String(query), limit))
  ipcMain.handle('ui:read', () => ui.read())
  ipcMain.handle('ui:write', (_e, value) => ui.write(value))
  ipcMain.handle('export', (_e, request) => exportDocument({ store, win: getWindow() }, request))
  ipcMain.handle('openLink', (_e, url) => openLink(url))
  ipcMain.handle('openPdf', (_e, id) => openPdf(store, id))
  ipcMain.handle('savePicture', (_e, picture) => savePicture(getWindow(), picture))
  ipcMain.handle('fullScreen', (_e, on) => getWindow().setFullScreen(on ?? !getWindow().isFullScreen()))
  ipcMain.handle('spellLanguages', () => process.platform === 'darwin' ? [] : getWindow().webContents.session.getSpellCheckerLanguages())
  ipcMain.handle('edit', (_e, action, value) => {
    const contents = getWindow().webContents
    if (['cut', 'copy', 'paste', 'selectAll'].includes(action)) contents[action]()
    else if (action === 'replace') contents.replaceMisspelling(value)
    else if (action === 'learn') contents.session.addWordToSpellCheckerDictionary(value)
  })
}

module.exports = { registerIpc }
