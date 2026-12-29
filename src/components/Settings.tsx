import { useEffect, useState } from 'react'
import { BackupInfo, FONTS, Ui, UpdateStatus, bridge, store } from '../lib/api'
import { when } from '../lib/date'
import { count, errorText, t } from '../lib/i18n'
import { Confirm, Dialog, Question } from './Dialog'
import { PatchNotes } from './PatchNotes'
import { Updates } from './Updates'
import { Select } from './ui'

const TRASH_DAYS = [0, 7, 30, 90, 365]
const days = (n: number) => n ? t('After {n}', { n: count(n, 'day') }) : t('Never')

export type SettingsTab = 'general' | 'writing' | 'data' | 'updates' | 'news'
const TABS: [SettingsTab, string][] = [['general', 'General'], ['writing', 'Writing'], ['data', 'Backup and Trash'], ['updates', 'Updates'], ['news', 'What’s new']]

export function Settings({ beforeBackup, ui, setUi, languages, update, onInstall, onRestore, onClose }: {
  beforeBackup: () => Promise<void>
  ui: Ui; setUi: (patch: Partial<Ui>) => void; languages: string[]; update: UpdateStatus | null
  onInstall: () => void; onRestore: () => void; onClose: () => void
}) {
  // A waiting update is most likely why Settings was opened.
  const [tab, setTab] = useState<SettingsTab>(() => update && ['available', 'downloading', 'ready'].includes(update.state) ? 'updates' : 'general')
  const [question, setQuestion] = useState<Question | null>(null)
  const [message, setMessage] = useState('')
  const [backup, setBackup] = useState<{ lastAuto: number | null; error: string | null }>({ lastAuto: null, error: null })
  const report = (e: unknown) => setMessage(errorText(e))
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
      title: t('Delete old items now?'), yes: t('Delete permanently'), run: change,
      body: t('{n} older than {days} in the Trash will be deleted permanently.', { n: count(expired, 'item'), days: count(value, 'day') }),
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

  async function cleanup() {
    setMessage('')
    await beforeBackup()
    const n = await bridge.backup.cleanup()
    if (n !== null) setMessage(n ? t('Removed {n} unused files.', { n }) : t('No unused files to remove.'))
  }

  async function backupNow() {
    setMessage('')
    await beforeBackup()
    const made = await bridge.backup.now()
    if (made) setMessage(t('Backup saved in {path}', { path: made }))
  }

  async function restore() {
    setMessage('')
    const info: BackupInfo | null = await bridge.backup.choose()
    if (!info) return
    setQuestion({
      title: t('Restore this backup?'), yes: t('Restore and restart'), run: onRestore,
      body: t('Backup from {when} (projects: {projects}, pages: {pages}). It replaces your current library, which is kept in a separate folder. Habka will restart.', { when: when(info.createdAt), projects: info.projects, pages: info.pages })
        + ' ' + t('Automatic trash cleanup will be off until you enable it again.')
        + (info.verified ? '' : ' ' + t('Older backup without file checksums. Only restore a copy you trust.')),
    })
  }

  const stepper = (label: string, key: 'fontSize' | 'lineHeight' | 'measure', min: number, max: number, step: number) => (
    <label>{label}<input type="range" min={min} max={max} step={step} value={ui[key]} onChange={(e) => setUi({ [key]: Number(e.target.value) })} /><output>{ui[key]}</output></label>
  )

  return (
    <>
      <Dialog title={t('Settings')} onClose={onClose} wide>
        <div className="settings-layout">
          <div className="settings-tabs" role="tablist" aria-label={t('Sections')} aria-orientation="vertical">
            {TABS.map(([key, label]) => <button type="button" role="tab" key={key} aria-selected={tab === key} onClick={() => setTab(key)}>{t(label)}</button>)}
          </div>
          <div className="settings form" role="tabpanel">
            {tab === 'general' && <section>
              <label>{t('Language')}<Select title={t('Language')} value={ui.language!} options={[['ar', 'العربية'], ['en', 'English']]} onChange={(v) => setUi({ language: v as Ui['language'] })} /></label>
              <label>{t('Theme')}<Select title={t('Theme')} value={ui.theme} options={[['light', t('Light')], ['dark', t('Dark')]]} onChange={(v) => setUi({ theme: v as Ui['theme'] })} /></label>
              <label>{t('Page font')}<Select title={t('Page font')} value={ui.font} options={FONTS.map((f): [string, string] => [f, f])} onChange={(font) => setUi({ font })} /></label>
              {stepper(t('Text size'), 'fontSize', 15, 26, 1)}
              {stepper(t('Line height'), 'lineHeight', 1.3, 2.2, 0.1)}
              {stepper(t('Column width'), 'measure', 50, 90, 2)}
              <label>{t('Paragraphs')}<Select title={t('Paragraphs')} value={ui.paragraphStyle} options={[['spaced', t('Spaced')], ['indented', t('Indented, like a book')]]} onChange={(v) => setUi({ paragraphStyle: v as Ui['paragraphStyle'] })} /></label>
            </section>}
            {tab === 'writing' && <section>
              <label className="check"><input type="checkbox" checked={ui.spellcheck} onChange={(e) => setUi({ spellcheck: e.target.checked })} />{t('Check spelling')}</label>
              <p>{languages.length ? t('Languages: {list}', { list: languages.join(', ') }) : t('Languages follow your system settings.')}</p>
              <label className="check"><input type="checkbox" checked={ui.typewriter} onChange={(e) => setUi({ typewriter: e.target.checked })} />{t('Typewriter scrolling')}</label>
            </section>}
            {tab === 'data' && <>
              <section>
                <h3>{t('Backup')}</h3>
                <p>{t('A full backup is a folder with all your writing and pictures. Keep one on another disk or a USB stick.')}</p>
                <p>{t('Your library and backups are not encrypted. Use a private, encrypted drive for sensitive work.')}</p>
                <div className="row-actions">
                  <button type="button" className="text-action" onClick={() => { backupNow().catch(report) }}>{t('Back up now…')}</button>
                  <button type="button" className="text-action" onClick={() => { restore().catch(report) }}>{t('Restore a backup…')}</button>
                </div>
                <label>{t('Automatic')}<Select title={t('Automatic backup')} value={ui.backupEvery} options={[['off', t('Off')], ['daily', t('Every day')], ['weekly', t('Every week')]]} onChange={(v) => { chooseEvery(v as Ui['backupEvery']).catch(report) }} /></label>
                {ui.backupEvery !== 'off' && <>
                  <p dir="ltr">{ui.backupFolder}</p>
                  <button type="button" className="text-action" onClick={() => { changeFolder().catch(report) }}>{t('Change folder…')}</button>
                  <p>{backup.error ? t('Last attempt failed: {why}', { why: t(backup.error) }) : backup.lastAuto ? t('Last automatic backup: {when}.', { when: when(new Date(backup.lastAuto).toISOString()) }) : t('No automatic backup yet.')} {t('The newest 5 are kept. Backups are made while Habka is open.')}</p>
                </>}
                <button type="button" className="text-action" onClick={() => { cleanup().catch(report) }}>{t('Review unused attachments…')}</button>
                {message && <p role="status" className="notice" dir="auto">{message}</p>}
              </section>
              <section>
                <h3>{t('Trash')}</h3>
                <label>{t('Delete forever')}<Select title={t('Delete from Trash')} value={String(ui.trashDays)} options={TRASH_DAYS.map((n): [string, string] => [String(n), days(n)])} onChange={(v) => { chooseTrashDays(Number(v)).catch(report) }} /></label>
              </section>
            </>}
            {tab === 'updates' && update && <>
              <Updates status={update} onInstall={onInstall} />
              {update.notes && ['available', 'downloading', 'ready'].includes(update.state) && <p className="release-notes" dir="auto">{update.notes}</p>}
            </>}
            {tab === 'news' && <PatchNotes installed={update?.version} />}
          </div>
        </div>
      </Dialog>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </>
  )
}
