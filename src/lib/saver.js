// Debounced, serialised autosave. A change is forgotten only after the
// storage layer confirms it; failures are kept and retried.
export function createSaver({ save, onState, onSaved, delay = 600, maxWait = 3000, retry = 4000 }) {
  const pending = new Map() // document id -> { field: value | () => value }
  let timer = null
  let firstDirtyAt = 0
  let chain = Promise.resolve(true)
  let failing = false

  function schedule(ms) {
    clearTimeout(timer)
    timer = setTimeout(flush, ms)
  }

  function change(id, patch) {
    if (!pending.size) firstDirtyAt = Date.now()
    pending.set(id, { ...pending.get(id), ...patch })
    onState?.(failing ? 'error' : 'dirty')
    schedule(Math.max(0, Math.min(delay, firstDirtyAt + maxWait - Date.now())))
  }

  async function drain() {
    clearTimeout(timer)
    for (const id of [...pending.keys()]) {
      // Lazy values are read now, synchronously, while the editor is still alive.
      const patch = {}
      for (const [key, value] of Object.entries(pending.get(id))) patch[key] = typeof value === 'function' ? value() : value
      pending.delete(id)
      try {
        const saved = await save(id, patch)
        // Never echo an older field into a controlled input while its next write is queued.
        const queued = pending.get(id)
        if (saved && queued) {
          const current = { ...saved }
          for (const key of ['title', 'status', 'docType']) if (key in queued) current[key] = queued[key]
          onSaved?.(current)
        } else onSaved?.(saved)
      } catch (error) {
        console.error('Save failed', error)
        pending.set(id, { ...patch, ...pending.get(id) }) // newer edits win
        failing = true
        onState?.('error')
        schedule(retry)
        return false
      }
    }
    failing = false
    onState?.(pending.size ? 'dirty' : 'saved')
    // More input can arrive while the storage call is in flight.
    // Keep close, restore and navigation blocked until that input is saved too.
    return pending.size === 0
  }

  function flush() {
    chain = chain.then(drain, drain)
    return chain
  }

  // Read lazy values immediately, e.g. just before an editor is destroyed.
  function capture(id) {
    const patch = pending.get(id)
    if (patch) for (const key of Object.keys(patch)) if (typeof patch[key] === 'function') patch[key] = patch[key]()
  }

  return { change, flush, capture, isDirty: () => pending.size > 0 }
}
