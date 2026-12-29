const fs = require('node:fs')
const path = require('node:path')

// Library assets have exactly two components on every platform. Never follow links.
function checkedPath(root, name) {
  const parts = name.split(/[\\/]/)
  let current = root
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || /[:\0]/.test(part)) throw new Error('Invalid attachment path')
    current = path.join(current, part)
    if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Unexpected link in library')
  }
  return current
}

function assetPath(root, file) {
  if (!/^[a-zA-Z0-9_-]+[\\/][a-zA-Z0-9_-]+\.(png|jpe?g|gif|webp|pdf)$/i.test(file)) throw new Error('Invalid attachment path')
  return checkedPath(root, 'assets/' + file)
}

module.exports = { assetPath, checkedPath }
