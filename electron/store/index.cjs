// The data layer: the only code that touches the database and the image files.
// It has no Electron dependency, so it can be tested with plain Node
// (and reused later by another application).
const { openDatabase } = require('./database.cjs')
const { countText } = require('./text.cjs')
const { projectsMethods } = require('./projects.cjs')
const { documentsMethods } = require('./documents.cjs')
const { trashMethods } = require('./trash.cjs')
const { libraryMethods } = require('./library.cjs')
const { boardsMethods } = require('./boards.cjs')
const { charactersMethods } = require('./characters.cjs')
const { sectionsMethods } = require('./sections.cjs')
const { referencesMethods, sniffImage } = require('./references.cjs')
const { backupMethods } = require('./backup.cjs')
const { purgeMethods } = require('./purge.cjs')
const { revisionsMethods } = require('./revisions.cjs')
const { fullBackupMethods } = require('./full-backup.cjs')

const { recoveryMethods } = require('./recover.cjs')
const { mobileMethods } = require('./mobile.cjs')
const GROUPS = [mobileMethods, recoveryMethods, projectsMethods, documentsMethods, trashMethods, libraryMethods, boardsMethods, charactersMethods, sectionsMethods, referencesMethods, backupMethods,
  purgeMethods, revisionsMethods, fullBackupMethods]

function openStore(root, { now = () => new Date() } = {}) {
  const database = openDatabase(root)
  // Safe to call twice: restoring a backup closes the store before the app quits.
  let open = true
  const api = { close: () => { if (open) { open = false; database.db.close() } } }
  const context = { ...database, root, now, stamp: () => now().toISOString(), api }
  for (const methods of GROUPS) Object.assign(api, methods(context))
  return api
}

module.exports = { openStore, countText, sniffImage }
