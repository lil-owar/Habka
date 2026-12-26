import { UpdateStatus, bridge } from '../lib/api'
import { t } from '../lib/i18n'

export function Updates({ status, onInstall }: { status: UpdateStatus; onInstall: () => void }) {
  const text = {
    unsupported: t('Updates arrive in the installed app'), idle: '', checking: t('Checking…'), current: t('You have the latest version'),
    available: t('Version {v} is available', { v: status.next! }), downloading: t('Downloading {v}… {n}%', { v: status.next!, n: status.percent ?? 0 }), ready: t('Version {v} is ready', { v: status.next! }), error: t('Could not check for updates'),
  }[status.state]
  return (
    <footer className="updates">
      <span>{t('Nibras {v}', { v: status.version })}</span>
      {text && <span role="status">{text}</span>}
      {status.state === 'available' && <button type="button" className="text-action" onClick={() => bridge.update.download()}>{t('Download')}</button>}
      {status.state === 'ready' && <button type="button" className="text-action" onClick={onInstall}>{t('Restart and update')}</button>}
      {['idle', 'current', 'error'].includes(status.state) && <button type="button" className="text-action" onClick={() => bridge.update.check()}>{t('Check for updates')}</button>}
    </footer>
  )
}
