// Full backups from the interface, the automatic schedule, and restoring.
const { app, dialog } = require('electron')
const { inspectBackup, restoreLibrary } = require('./store/full-backup.cjs')
const { say } = require('./say.cjs')

const HOUR = 60 * 60 * 1000
const EVERY = { daily: 24 * HOUR, weekly: 7 * 24 * HOUR }

function setupBackups({ ipcMain, store, dataRoot, preferences, getWindow, allowClose }) {
  let lastError = null

  const pickFolder = async (title) => {
    const picked = await dialog.showOpenDialog(getWindow(), { title, properties: ['openDirectory', 'createDirectory'] })
    return picked.canceled ? null : picked.filePaths[0]
  }

  // Automatic upkeep: empty old Trash, and back up when one is due.
  function tidy() {
    const settings = preferences.read()
    try { store.purgeExpired(settings.trashDays) } catch (error) { console.error('Emptying old Trash failed', error) }
    const every = EVERY[settings.backupEvery]
    if (!every || !settings.backupFolder) { lastError = null; return }
    try {
      if (Date.now() - store.lastAutoBackup(settings.backupFolder) >= every) store.createFullBackup(settings.backupFolder, { auto: true })
      lastError = null
    } catch (error) {
      console.error('Automatic backup failed', error)
      lastError = error.message
    }
  }

  ipcMain.handle('backup:pickFolder', () => pickFolder(say('Folder for backups', 'مجلد النسخ الاحتياطية')))
  ipcMain.handle('backup:now', async () => {
    const folder = await pickFolder(say('Save a full backup in', 'احفظ نسخة كاملة في'))
    return folder && store.createFullBackup(folder).path
  })
  ipcMain.handle('backup:status', () => {
    const folder = preferences.read().backupFolder
    return { lastAuto: folder ? store.lastAutoBackup(folder) || null : null, error: lastError }
  })
  ipcMain.handle('backup:run', () => { tidy(); return lastError })
  ipcMain.handle('backup:cleanup', async () => {
    const files = store.unusedAssets()
    if (!files.length) return 0
    const mb = (files.reduce((sum, f) => sum + f.bytes, 0) / 1048576).toFixed(2)
    const choice = await dialog.showMessageBox(getWindow(), {
      type: 'warning', defaultId: 0, cancelId: 0,
      buttons: [say('Cancel', 'إلغاء'), say('Delete permanently', 'حذف نهائي')],
      message: say('Delete unused attachments?', 'حذف المرفقات غير المستخدمة؟'),
      detail: files.length + ' ' + say('files', 'ملفات') + ' (' + mb + ' MB)\n' +
        say('Files added in the past day and files used in the Trash, revisions or local snapshots are kept.',
          'تُستثنى ملفات آخر 24 ساعة والملفات المستخدمة في المحذوفات أو الإصدارات السابقة أو النسخ المحلية.'),
    })
    if (choice.response !== 1) return null
    return store.cleanUnused(files)
  })
  let chosen = null // only a folder the writer picked and was shown can be restored
  ipcMain.handle('backup:choose', async () => {
    chosen = null
    const folder = await pickFolder(say('Choose a backup to restore', 'اختر نسخة لاستعادتها'))
    if (!folder) return null
    const info = inspectBackup(folder)
    chosen = folder
    return info
  })
  // The page has saved everything before it asks for this.
  ipcMain.handle('backup:restore', () => {
    if (!chosen) return
    inspectBackup(chosen)
    store.close()
    try {
      restoreLibrary(dataRoot, chosen)
    } catch (error) {
      dialog.showErrorBox(say('The backup could not be restored', 'تعذّرت استعادة النسخة'), `${error.message}\n\n${say('Your library was not changed.', 'لم تتغيّر مكتبتك.')}`)
    }
    // Start again, so nothing on screen belongs to the library that was replaced.
    allowClose()
    app.relaunch()
    app.exit(0)
  })

  setTimeout(tidy, 2000)
  setInterval(tidy, HOUR).unref?.()
}

module.exports = { setupBackups }
