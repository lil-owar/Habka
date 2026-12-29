// Each search gets a short-lived read-only connection. A newer query cancels the previous one.
const path = require('node:path')
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads')

if (!isMainThread) {
  const { DatabaseSync } = require('node:sqlite')
  const { libraryMethods } = require('./store/library.cjs')
  const db = new DatabaseSync(workerData.file, { readOnly: true })
  let results
  try {
    const library = libraryMethods({ all: sql => db.prepare(sql).iterate() })
    results = library.search(workerData.query, workerData.limit)
  } finally { db.close() }
  parentPort.postMessage(results)
}

function createSearch(root) {
  const file = path.join(root, 'library.sqlite')
  let active
  return async (query, limit = 51) => {
    if (active) active.terminate()
    if (query.trim().length < 2) return []
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid search limit')
    return new Promise((resolve, reject) => {
      const worker = active = new Worker(__filename, { workerData: { file, query, limit } })
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', code => {
        if (worker !== active) return resolve([])
        active = null
        if (code) reject(new Error('Search stopped'))
      })
    })
  }
}

module.exports = { createSearch }
