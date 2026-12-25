import { UpdateStatus, bridge } from '../lib/api'

export function Updates({ status, onInstall }: { status: UpdateStatus; onInstall: () => void }) {
  const text = {
    unsupported: 'Updates arrive in the installed app', idle: '', checking: 'Checking…', current: 'You have the latest version',
    downloading: `Downloading ${status.next}…`, ready: `Version ${status.next} is ready`, error: 'Could not check for updates',
  }[status.state]
  return (
    <footer className="updates">
      <span>Nibras {status.version}</span>
      {text && <span role="status">{text}</span>}
      {status.state === 'ready' && <button type="button" className="text-action" onClick={onInstall}>Restart and update</button>}
      {['idle', 'current', 'error'].includes(status.state) && <button type="button" className="text-action" onClick={() => bridge.update.check()}>Check for updates</button>}
    </footer>
  )
}
