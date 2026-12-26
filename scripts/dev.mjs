// `npm run dev`: changes in src/ appear instantly; changes in electron/ restart the app.
// It uses its own data folder (.dev-data), so experiments never touch your real writing.
import { spawn } from 'node:child_process'
import { watch } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import electron from 'electron'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, server: { host: '127.0.0.1' } })
await server.listen()
const url = server.resolvedUrls.local[0]

let child, restarting = false, timer
function start() {
  child = spawn(electron, [root, ...process.argv.slice(2)], {
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, MIHBAR_DEV_URL: url, MIHBAR_DATA: process.env.MIHBAR_DATA || `${root}/.dev-data` },
  })
  child.on('exit', async () => {
    if (restarting) { restarting = false; start() }
    else { await server.close(); process.exit() }
  })
}
watch(`${root}/electron`, { recursive: true }, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (restarting) return
    restarting = true
    child.send('restart')
  }, 300)
})
start()
