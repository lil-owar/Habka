// The interface speaks English or Arabic. The writing itself is never touched.
import { AR } from './ar.js'

export type Lang = 'en' | 'ar'
let lang: Lang = 'en'
const words = AR as Record<string, string>

export const language = () => lang
export const systemLanguage = (): Lang => navigator.language.startsWith('ar') ? 'ar' : 'en'

export function setLanguage(next: Lang) {
  if (next === lang && document.documentElement.lang === next) return
  lang = next
  document.documentElement.lang = next
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr'
  window.dispatchEvent(new Event('nibras-language'))
}

export const t = (text: string, values?: Record<string, string | number>) =>
  (lang === 'ar' ? words[text] ?? text : text).replace(/\{(\w+)\}/g, (all, key) => values && key in values ? String(values[key]) : all)

// Messages from the main process arrive wrapped by Electron.
export const errorText = (error: unknown) =>
  t(((error as Error)?.message ?? String(error)).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))

const UNITS = {
  page: { en: ['page', 'pages'], ar: ['صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'] },
  word: { en: ['word', 'words'], ar: ['كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة'] },
  project: { en: ['project', 'projects'], ar: ['مشروع واحد', 'مشروعان', 'مشاريع', 'مشروعاً'] },
  item: { en: ['item', 'items'], ar: ['عنصر واحد', 'عنصران', 'عناصر', 'عنصراً'] },
  day: { en: ['day', 'days'], ar: ['يوم واحد', 'يومان', 'أيام', 'يوماً'] },
}

// "3 pages", "3 صفحات": Arabic counts one, two, a few and many differently.
export function count(n: number, unit: keyof typeof UNITS) {
  const shown = n.toLocaleString('en-US')
  if (lang === 'en') return `${shown} ${UNITS[unit].en[n === 1 ? 0 : 1]}`
  const [one, two, few, many] = UNITS[unit].ar
  if (n === 1) return one
  if (n === 2) return two
  const rest = n % 100
  return `${shown} ${rest >= 3 && rest <= 10 ? few : many}`
}

export const locale = () => lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
