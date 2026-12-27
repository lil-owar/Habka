// Decides which user-data folder holds the library. Must run before the app is ready.
const fs = require('node:fs')
const path = require('node:path')

function chooseDataFolder(app) {
  if (process.env.MIHBAR_DATA) app.setPath('userData', process.env.MIHBAR_DATA)
  else if (require('../package.json').habkaPreview) app.setPath('userData', path.join(app.getPath('appData'), 'HabkaPreview'))
  else {
    // Keep the same library and Chromium profile when productName changes to Habka.
    app.setPath('userData', path.join(app.getPath('appData'), 'Nibras'))
    // The app used to be called Mihbar. Writing done then stays where it is and keeps being used.
    const old = path.join(app.getPath('appData'), 'Mihbar')
    const has = (dir) => fs.existsSync(path.join(dir, 'library', 'library.sqlite'))
    if (has(old) && !has(app.getPath('userData'))) app.setPath('userData', old)
  }
}

module.exports = { chooseDataFolder }
