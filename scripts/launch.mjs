// Used by the double-click launchers: rebuild only if the code changed, then open.
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import electron from 'electron'

const root = fileURLToPath(new URL('..', import.meta.url))
const newest = (p) => statSync(p).isDirectory()
  ? Math.max(statSync(p).mtimeMs, ...readdirSync(p).map((f) => newest(`${p}/${f}`)))
  : statSync(p).mtimeMs
const built = `${root}/dist/index.html`

if (!existsSync(built) || ['src', 'public', 'index.html', 'vite.config.mjs', 'package.json'].some((p) => newest(`${root}/${p}`) > statSync(built).mtimeMs)) {
  console.log('Preparing Nibras...')
  const { build } = await import('vite')
  await build({ root })
}
spawn(electron, [root], { detached: true, stdio: 'ignore' }).unref()
