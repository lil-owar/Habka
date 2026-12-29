const path = require('node:path')
const { pathToFileURL } = require('node:url')

function trustedSender(event, win, devUrl) {
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return false
  const frame = event.senderFrame
  if (!frame || frame !== win.webContents.mainFrame) return false
  try {
    const url = new URL(frame.url)
    if (devUrl) return url.origin === new URL(devUrl).origin
    url.hash = ''
    return url.href === pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).href
  } catch { return false }
}

function trustedIpc(ipcMain, getWindow, devUrl) {
  return {
    handle(channel, callback) {
      ipcMain.handle(channel, (event, ...args) => {
        if (!trustedSender(event, getWindow(), devUrl)) throw new Error('Untrusted window')
        return callback(event, ...args)
      })
    },
    on(channel, callback) {
      ipcMain.on(channel, (event, ...args) => {
        if (!trustedSender(event, getWindow(), devUrl)) { event.returnValue = []; return }
        callback(event, ...args)
      })
    },
  }
}

module.exports = { trustedIpc, trustedSender }
