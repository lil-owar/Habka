// Footnotes, margin notes, and jumping to a place in the page.
import { Mark, Node } from '@tiptap/core'
import type { Editor } from '@tiptap/react'

export const Footnote = Node.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false, // a selected number would be replaced by the next key typed
  addAttributes: () => ({
    text: { default: '', parseHTML: (el) => el.getAttribute('data-footnote') ?? '', renderHTML: (a) => ({ 'data-footnote': a.text }) },
  }),
  parseHTML: () => [{ tag: 'sup[data-footnote]' }],
  renderHTML: ({ HTMLAttributes }) => ['sup', HTMLAttributes],
})

// A private note attached to some words. It never appears in exports.
export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes: () => ({
    id: { default: null, parseHTML: (el) => el.getAttribute('data-comment'), renderHTML: (a) => ({ 'data-comment': a.id }) },
    note: { default: '', parseHTML: (el) => el.getAttribute('data-note') ?? '', renderHTML: (a) => ({ 'data-note': a.note }) },
  }),
  parseHTML: () => [{ tag: 'span[data-comment]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
})

export interface MarginNote { id: string; note: string; quote: string; from: number; to: number }
export interface Foot { pos: number; text: string }

export function collectNotes(editor: Editor) {
  const notes = new Map<string, MarginNote>()
  const feet: Foot[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'footnote') feet.push({ pos, text: node.attrs.text })
    const mark = node.marks.find((m) => m.type.name === 'comment')
    if (!mark || !node.isText) return
    const seen = notes.get(mark.attrs.id)
    if (seen) { seen.quote += node.text; seen.to = pos + node.nodeSize }
    else notes.set(mark.attrs.id, { id: mark.attrs.id, note: mark.attrs.note, quote: node.text!, from: pos, to: pos + node.nodeSize })
  })
  return { notes: [...notes.values()], feet }
}

// Rewrite (note = string) or remove (note = null) every piece of one margin note.
export function setNote(editor: Editor, id: string, note: string | null) {
  const type = editor.schema.marks.comment
  const tr = editor.state.tr
  editor.state.doc.descendants((node, pos) => {
    const mark = node.marks.find((m) => m.type === type && m.attrs.id === id)
    if (!mark) return
    tr.removeMark(pos, pos + node.nodeSize, mark)
    if (note !== null) tr.addMark(pos, pos + node.nodeSize, type.create({ id, note }))
  })
  editor.view.dispatch(tr)
}

export function setFoot(editor: Editor, pos: number, text: string | null) {
  const node = editor.state.doc.nodeAt(pos)
  if (node?.type.name !== 'footnote') return
  editor.view.dispatch(text === null ? editor.state.tr.delete(pos, pos + node.nodeSize) : editor.state.tr.setNodeMarkup(pos, undefined, { text }))
}

export function jump(editor: Editor, from: number, to: number) {
  if (editor.state.doc.nodeAt(from)?.type.name === 'footnote') editor.commands.setTextSelection(to)
  else editor.commands.setTextSelection({ from, to })
  editor.view.focus()
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return
    const { node } = editor.view.domAtPos(from)
    const atom = editor.view.nodeDOM(from)
    const element = atom instanceof HTMLElement ? atom : node instanceof HTMLElement ? node : node.parentElement
    element?.scrollIntoView({ block: 'center' })
  })
}

export interface Hit { kind: 'title' | 'text' | 'footnote' | 'note'; snippet: string; match: string; nth: number; noteId?: string }

// Find the same occurrence the storage layer found.
export function jumpToHit(editor: Editor, hit: Hit) {
  const { notes, feet } = collectNotes(editor)
  if (hit.kind === 'note') { const n = notes.find((x) => x.id === hit.noteId); if (n) jump(editor, n.from, n.to); return }
  if (hit.kind === 'footnote') { const f = feet[hit.nth]; if (f) jump(editor, f.pos, f.pos + 1); return }
  if (hit.kind !== 'text') return
  let left = hit.nth
  let done = false
  editor.state.doc.descendants((block, pos) => {
    if (done || !block.isTextblock) return !done
    let text = ''
    const at: number[] = []
    block.forEach((child, offset) => {
      const value = child.isText ? child.text! : child.type.name === 'hardBreak' ? '\n' : ''
      for (let i = 0; i < value.length; i++) { text += value[i]; at.push(pos + 1 + offset + i) }
    })
    for (let i = text.indexOf(hit.match); i !== -1; i = text.indexOf(hit.match, i + hit.match.length)) {
      if (left-- === 0) { jump(editor, at[i], at[i + hit.match.length - 1] + 1); done = true; break }
    }
    return false
  })
}
