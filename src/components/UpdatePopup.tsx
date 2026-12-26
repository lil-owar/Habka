import { ReactNode } from 'react'
import { UpdateStatus, bridge } from '../lib/api'
import { t } from '../lib/i18n'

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
        <div className="update-popup" role="dialog" aria-label={t('Update available')}>
          <strong>{t(status.state === 'ready' ? 'Version {v} is ready' : 'Version {v} is available', { v: status.next! })}</strong>
          {status.notes && <p dir="auto">{status.notes}</p>}
          <div>
            <button type="button" className="text-action quiet" onClick={() => offer.onDismiss(status.next!)}>{t('Later')}</button>
            {status.state === 'available' && <button type="button" className="text-action strong" onClick={() => bridge.update.download()}>{t('Download')}</button>}
            {status.state === 'downloading' && <span role="status">{t('Downloading… {n}%', { n: status.percent ?? 0 })}</span>}
            {status.state === 'ready' && <button type="button" className="text-action strong" onClick={offer.onInstall}>{t('Restart and update')}</button>}
          </div>
        </div>
      )}
    </span>
  )
}
