// The few messages the main process shows itself, in the language the writer chose.
const { app } = require('electron')
const path = require('node:path')
const { preferences } = require('./preferences.cjs')

function say(english, arabic) {
  const chosen = preferences(path.join(app.getPath('userData'), 'library')).read().language
  return (chosen ?? app.getLocale()).startsWith('ar') ? arabic : english
}

module.exports = { say }
