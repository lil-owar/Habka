// Asks where to save, then writes the page as PDF, HTML or Word.
const { app, BrowserWindow, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { buildHtml, buildDocx } = require('./export/index.cjs')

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
async function exportDocument({ store, win }, { id, format, bodyHtml, font, paragraphStyle, page = A4 }) {
  if (!['docx', 'pdf', 'html'].includes(format)) throw new Error('Unsupported export format')
  const doc = store.getDocument(id)
  const safe = doc.title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Untitled'
  let target = !app.isPackaged && process.env.MIHBAR_EXPORT_DIR && path.join(process.env.MIHBAR_EXPORT_DIR, `${safe}.${format}`)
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

module.exports = { exportDocument }
