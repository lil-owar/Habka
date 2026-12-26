// Turns a .docx into a page. Only what the manuscript can hold is kept;
// pictures go into the library and footnotes become real footnotes.
import { generateJSON } from '@tiptap/core'
import { extensions } from '../editor/extensions'
import { assetUrl } from './api'
import { importImage } from './images'
import { t } from './i18n'

const STYLES = [
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
  'u => u',
  'highlight => mark',
]

export async function readWord(projectId: string, file: File) {
  const { default: mammoth } = await import('mammoth')
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: STYLES })
    .catch(() => { throw new Error(t('This is not a readable .docx file')) })
  const page = new DOMParser().parseFromString(value, 'text/html')

  for (const ref of [...page.querySelectorAll('sup > a[id*="note-ref-"]')]) {
    const note = page.getElementById(ref.getAttribute('href')!.slice(1))
    if (!note) continue
    note.querySelectorAll('a[href*="note-ref-"]').forEach((back) => back.remove())
    const sup = page.createElement('sup')
    sup.setAttribute('data-footnote', [...note.children].map((p) => p.textContent!.trim()).filter(Boolean).join('\n') || note.textContent!.trim())
    ref.parentElement!.replaceWith(sup)
  }
  page.querySelectorAll('li[id^="footnote-"], li[id^="endnote-"]').forEach((li) => {
    const list = li.parentElement!
    li.remove()
    if (!list.children.length) list.remove()
  })

  let skipped = 0
  for (const img of [...page.querySelectorAll('img')]) {
    try {
      const blob = fromDataUrl(img.src)
      const asset = await importImage(projectId, new File([blob], img.alt || 'image', { type: blob.type }))
      img.setAttribute('src', assetUrl(asset.id))
      // A small picture keeps its own size instead of being stretched across the column.
      img.setAttribute('data-width', String(Math.max(10, Math.min(100, Math.round(asset.width / 6.5)))))
    } catch { img.remove(); skipped++ } // drawings in formats a browser cannot show
  }
  // Pictures are blocks here; lift them out of the paragraph Word had them in.
  for (const img of [...page.querySelectorAll('p img, h1 img, h2 img, h3 img')]) {
    const block = img.closest('p, h1, h2, h3')!
    block.before(img)
    if (!block.textContent!.trim() && !block.children.length) block.remove()
  }

  const content = generateJSON(page.body.innerHTML || '<p></p>', extensions)
  return { title: file.name.replace(/\.docx$/i, ''), content, skipped }
}

// The pictures arrive as data: URLs, which the page may show but not fetch.
function fromDataUrl(url: string) {
  const [head, data] = url.split(',')
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: head.slice(5).split(';')[0] })
}

export function pickWord(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.docx' })
    input.onchange = () => resolve([...(input.files ?? [])])
    input.click()
  })
}
