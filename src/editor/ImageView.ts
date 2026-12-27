import type { NodeViewRendererProps } from '@tiptap/core'
import { t } from '../lib/i18n'

// An image on the page: click to select, drag the corner to resize.
export function ImageView({ node, editor, getPos }: NodeViewRendererProps) {
  let current = node
  const dom = document.createElement('figure')
  const img = document.createElement('img')
  const bar = document.createElement('div')
  const handle = document.createElement('span')
  bar.className = 'image-bar'
  handle.className = 'image-handle'
  dom.contentEditable = 'false'
  dom.append(img, bar, handle)

  const set = (attrs: object) => {
    const pos = getPos()
    if (typeof pos !== 'number') return
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...attrs }))
    editor.commands.setNodeSelection(pos)
  }
  const labels: (() => void)[] = []
  const button = (label: string, title: string, action: () => void) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' })
    labels.push(() => { b.textContent = t(label); b.title = t(title) })
    b.onmousedown = (e) => { e.preventDefault(); action() }
    bar.append(b)
  }
  button('Left', 'Wrap text on the right', () => set({ align: 'left', width: Math.min(current.attrs.width, 50) }))
  button('Center', 'Centre on its own line', () => set({ align: 'center' }))
  button('Right', 'Wrap text on the left', () => set({ align: 'right', width: Math.min(current.attrs.width, 50) }))
  button('Full', 'Full column width', () => set({ align: 'center', width: 100 }))

  handle.onpointerdown = (event) => {
    event.preventDefault()
    const column = dom.parentElement!.clientWidth
    const startX = event.clientX, startWidth = dom.offsetWidth
    const factor = current.attrs.align === 'center' ? 2 : current.attrs.align === 'right' ? -1 : 1
    let width = current.attrs.width
    const move = (e: PointerEvent) => {
      const dx = (current.attrs.align === 'right' ? -1 : 1) * (e.clientX - startX) * Math.abs(factor)
      width = Math.round(Math.min(100, Math.max(15, ((startWidth + dx) / column) * 100)))
      dom.style.width = `${width}%`
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      set({ width })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const render = () => {
    const src = mobileImages?.get(current.attrs.src) ?? current.attrs.src
    if (img.getAttribute('src') !== src) img.src = src
    img.alt = current.attrs.alt || ''
    dom.style.width = `${current.attrs.width}%`
    dom.dataset.align = current.attrs.align
  }
  render()
  const relabel = () => labels.forEach((set) => set())
  relabel()
  window.addEventListener('nibras-language', relabel)

  return {
    dom,
    destroy: () => window.removeEventListener('nibras-language', relabel),
    update(next: typeof node) {
      if (next.type !== current.type) return false
      current = next
      render()
      return true
    },
    selectNode: () => dom.classList.add('selected'),
    deselectNode: () => dom.classList.remove('selected'),
    stopEvent: (e: Event) => bar.contains(e.target as Node) || e.target === handle,
    ignoreMutation: () => true,
  }
}

let mobileImages: Map<string,string> | undefined
export function useMobileImages(images: Record<string,string>) { mobileImages = new Map(Object.entries(images)) }
