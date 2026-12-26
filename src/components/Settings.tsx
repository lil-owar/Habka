import { useEffect, useState } from 'react'
import { BackupInfo, FONTS, Ui, UpdateStatus, bridge, store } from '../lib/api'
import { when } from '../lib/date'
import { Confirm, Dialog, Question } from './Dialog'
import { Updates } from './Updates'
import { Select } from './ui'

const TRASH_DAYS = [0, 7, 30, 90, 365]
const days = (n: number) => n ? `After ${n} days` : 'Never'

export function Settings({ ui, setUi, languages, update, onInstall, onRestore, onClose }: {
  ui: Ui; setUi: (patch: Partial<Ui>) => void; languages: string[]; update: UpdateStatus | null
  onInstall: () => void; onRestore: () => void; onClose: () => void
}) {
  const [question, setQuestion] = useState<Question | null>(null)
  const [message, setMessage] = useState('')
  const [backup, setBackup] = useState<{ lastAuto: number | null; error: string | null }>({ lastAuto: null, error: null })
  const report = (e: unknown) => setMessage((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
  const refresh = () => bridge.backup.status().then(setBackup).catch(report)
  useEffect(() => { refresh() }, [])

  // Preferences reach the disk before the main process is asked to act on them.
  const apply = async (patch: Partial<Ui>) => {
    setUi(patch)
    await bridge.writeUi({ ...ui, ...patch })
    await bridge.backup.run()
    await refresh()
  }

  async function chooseTrashDays(value: number) {
    const expired = await store.countExpired(value)
    const change = () => { apply({ trashDays: value }).catch(report) }
    if (!expired) return change()
    setQuestion({
      title: 'Delete old items now?', yes: 'Delete permanently', run: change,
      body: `${expired} ${expired === 1 ? 'item has' : 'items have'} been in the Trash for more than ${value} days and will be deleted permanently.`,
    })
  }

  async function chooseEvery(every: Ui['backupEvery']) {
    const folder = every === 'off' || ui.backupFolder ? ui.backupFolder : await bridge.backup.pickFolder()
    if (every !== 'off' && !folder) return
    await apply({ backupEvery: every, backupFolder: folder ?? '' })
  }

  async function changeFolder() {
    const folder = await bridge.backup.pickFolder()
    if (folder) await apply({ backupFolder: folder })
  }

  async function backupNow() {
    setMessage('')
    const made = await bridge.backup.now()
    if (made) setMessage(`Backup saved in ${made}`)
  }

  async function restore() {
    setMessage('')
    const info: BackupInfo | null = await bridge.backup.choose()
    if (!info) return
    setQuestion({
      title: 'Restore this backup?', yes: 'Restore and restart', run: onRestore,
      body: `Backup from ${when(info.createdAt)}: ${info.projects} projects, ${info.pages} pages. It replaces your current library, which is kept in a separate folder. Nibras will restart.`,
    })
  }

  const stepper = (label: string, key: 'fontSize' | 'lineHeight' | 'measure', min: number, max: number, step: number) => (
    <label>{label}<input type="range" min={min} max={max} step={step} value={ui[key]} onChange={(e) => setUi({ [key]: Number(e.target.value) })} /><output>{ui[key]}</output></label>
  )

  return (
    <>
      <Dialog title="Settings" onClose={onClose}>
        <div className="settings form">
          <section>
            <h3>Appearance</h3>
            <label>Theme<Select title="Theme" value={ui.theme} options={[['light', 'Light'], ['dark', 'Dark']]} onChange={(v) => setUi({ theme: v as Ui['theme'] })} /></label>
            <label>Page font<Select title="Page font" value={ui.font} options={FONTS.map((f): [string, string] => [f, f])} onChange={(font) => setUi({ font })} /></label>
            {stepper('Text size', 'fontSize', 15, 26, 1)}
            {stepper('Line height', 'lineHeight', 1.3, 2.2, 0.1)}
            {stepper('Column width', 'measure', 50, 90, 2)}
            <label>Paragraphs<Select title="Paragraphs" value={ui.paragraphStyle} options={[['spaced', 'Spaced'], ['indented', 'Indented, like a book']]} onChange={(v) => setUi({ paragraphStyle: v as Ui['paragraphStyle'] })} /></label>
          </section>
          <section>
            <h3>Writing</h3>
            <label className="check"><input type="checkbox" checked={ui.spellcheck} onChange={(e) => setUi({ spellcheck: e.target.checked })} />Check spelling</label>
            <p>{languages.length ? `Languages: ${languages.join(', ')}` : 'Languages follow your system settings.'}</p>
            <label className="check"><input type="checkbox" checked={ui.typewriter} onChange={(e) => setUi({ typewriter: e.target.checked })} />Typewriter scrolling</label>
          </section>
          <section>
            <h3>Trash</h3>
            <label>Delete forever<Select title="Delete from Trash" value={String(ui.trashDays)} options={TRASH_DAYS.map((n): [string, string] => [String(n), days(n)])} onChange={(v) => { chooseTrashDays(Number(v)).catch(report) }} /></label>
          </section>
          <section>
            <h3>Backup</h3>
            <p>A full backup is a folder with all your writing and pictures. Keep one on another disk or a USB stick.</p>
            <div className="row-actions">
              <button type="button" className="text-action" onClick={() => { backupNow().catch(report) }}>Back up now…</button>
              <button type="button" className="text-action" onClick={() => { restore().catch(report) }}>Restore a backup…</button>
            </div>
            <label>Automatic<Select title="Automatic backup" value={ui.backupEvery} options={[['off', 'Off'], ['daily', 'Every day'], ['weekly', 'Every week']]} onChange={(v) => { chooseEvery(v as Ui['backupEvery']).catch(report) }} /></label>
            {ui.backupEvery !== 'off' && <>
              <p dir="auto">{ui.backupFolder}</p>
              <button type="button" className="text-action" onClick={() => { changeFolder().catch(report) }}>Change folder…</button>
              <p>{backup.error ? `Last attempt failed: ${backup.error}` : backup.lastAuto ? `Last automatic backup: ${when(new Date(backup.lastAuto).toISOString())}.` : 'No automatic backup yet.'} The newest 5 are kept. Backups are made while Nibras is open.</p>
            </>}
            {message && <p role="status" className="notice" dir="auto">{message}</p>}
          </section>
          {update && <Updates status={update} onInstall={onInstall} />}
        </div>
      </Dialog>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </>
  )
}
