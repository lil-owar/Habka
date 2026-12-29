// Hands a link or a stored PDF to the system, and saves a canvas picture.
const { app, dialog, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

// Only web addresses: a card must never be able to start a program.
function webUrl(text) {
  let url
  try { url = new URL(String(text)) } catch { throw new Error('This is not a web address') }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https links can be opened')
  return url.href
}

async function openLink(url) { await shell.openExternal(webUrl(url)) }

async function openPdf(store, id) {
  const asset = store.getAsset(id)
  if (asset?.mime !== 'application/pdf' || !fs.existsSync(asset.path)) throw new Error('This PDF is missing')
  const problem = await shell.openPath(asset.path)
  if (problem) throw new Error(problem)
}

async function savePicture(win, { name, bytes }) {
  const data = Buffer.from(bytes)
  if (data.toString('latin1', 1, 4) !== 'PNG') throw new Error('The picture could not be made')
  const safe = String(name).replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Canvas'
  let target = !app.isPackaged && process.env.MIHBAR_EXPORT_DIR && path.join(process.env.MIHBAR_EXPORT_DIR, `${safe}.png`)
  if (!target) {
    const picked = await dialog.showSaveDialog(win, { defaultPath: `${safe}.png`, filters: [{ name: 'PNG', extensions: ['png'] }] })
    if (picked.canceled) return null
    target = picked.filePath
  }
  fs.writeFileSync(target, data)
  return target
}

module.exports = { webUrl, openLink, openPdf, savePicture }
