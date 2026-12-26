import { ReactNode } from 'react'
import { UpdateStatus, bridge } from '../lib/api'

export interface UpdateOffer { status: UpdateStatus | null; dismissed: string | null; onDismiss: (version: string) => void; onInstall: () => void }

// Wraps the Settings button: a dot while an update waits, and a small card saying what is in it.
export function UpdatePopup({ offer, children }: { offer: UpdateOffer; children: ReactNode }) {
  const { status } = offer
  const waiting = status && ['available', 'downloading', 'ready'].includes(status.state)
  const open = waiting && offer.dismissed !== status.next
  return (
    <span className={`update-anchor ${waiting ? 'waiting' : ''}`}>
      {children}
      {open && (
        <div className="update-popup" role="dialog" aria-label="Update available">
          <strong>Version {status.next} {status.state === 'ready' ? 'is ready' : 'is available'}</strong>
          {status.notes && <p dir="auto">{status.notes}</p>}
          <div>
            <button type="button" className="text-action quiet" onClick={() => offer.onDismiss(status.next!)}>Later</button>
            {status.state === 'available' && <button type="button" className="text-action strong" onClick={() => bridge.update.download()}>Download</button>}
            {status.state === 'downloading' && <span role="status">Downloading… {status.percent ?? 0}%</span>}
            {status.state === 'ready' && <button type="button" className="text-action strong" onClick={offer.onInstall}>Restart and update</button>}
          </div>
        </div>
      )}
    </span>
  )
}
