import { language, locale } from './i18n'

// "Today, 22:41", "Yesterday, 09:05", "3 Dec", "3 Dec 2025"
export function when(iso: string) {
  const date = new Date(iso), now = new Date()
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((day(now) - day(date)) / 86400000)
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const ar = language() === 'ar'
  if (days <= 0) return ar ? `اليوم ${time}` : `Today, ${time}`
  if (days === 1) return ar ? `أمس ${time}` : `Yesterday, ${time}`
  return date.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}
