import { Ui } from '../lib/api'
import { Icon } from './icons'
import { UpdateOffer, UpdatePopup } from './UpdatePopup'
import { t } from '../lib/i18n'

// Settings, appearance and full screen sit at the foot of both side lists.
export function RailFoot({ theme, full, offer, onSettings, onTheme, onFullScreen }: {
  theme: Ui['theme']; full: boolean; offer: UpdateOffer; onSettings: () => void; onTheme: () => void; onFullScreen: () => void
}) {
  return (
    <>
      <UpdatePopup offer={offer}><button type="button" className="nav" title={t('Settings')} onClick={onSettings}><Icon name="settings" />{t('Settings')}</button></UpdatePopup>
      <button type="button" className="nav" title={t(theme === 'light' ? 'Dark mode' : 'Light mode')} onClick={onTheme}><Icon name={theme === 'light' ? 'moon' : 'sun'} />{t(theme === 'light' ? 'Dark mode' : 'Light mode')}</button>
      <button type="button" className="nav" title={t(full ? 'Leave full screen (Esc)' : 'Full screen')} onClick={onFullScreen}><Icon name={full ? 'exitscreen' : 'fullscreen'} />{t(full ? 'Leave full screen (Esc)' : 'Full screen')}</button>
    </>
  )
}
