// Find and replace inside the open page. Matches are only drawn over the text
// (decorations), so searching never changes what is saved.
import { Extension } from '@tiptap/core'
import type { Editor } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { ranges } from '../lib/find.js'

export interface Match { from: number; to: number }
export interface FindState { query: string; index: number; matches: Match[] }

const key = new PluginKey<FindState>('find')
const EMPTY: FindState = { query: '', index: 0, matches: [] }

function search(doc: PMNode, query: string): Match[] {
  const found: Match[] = []
  if (!query) return found
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true
    let text = ''
    const at: number[] = []
    block.forEach((child, offset) => {
      // Anything that is not text (a footnote, an image) stops a match from running across it.
      const value = child.isText ? child.text! : child.type.name === 'hardBreak' ? '\n' : '\uFFFC'
      for (let i = 0; i < value.length; i++) { text += value[i]; at.push(pos + 1 + offset + i) }
    })
    for (const [start, end] of ranges(text, query)) found.push({ from: at[start], to: at[end - 1] + 1 })
    return false
  })
  return found
}

export const Find = Extension.create({
  name: 'find',
  addProseMirrorPlugins: () => [new Plugin<FindState>({
    key,
    state: {
      init: () => EMPTY,
      apply(tr, value) {
        const meta = tr.getMeta(key) as { query?: string; index?: number } | undefined
        if (!meta && !tr.docChanged) return value
        const query = meta?.query ?? value.query
        const matches = tr.docChanged || query !== value.query ? search(tr.doc, query) : value.matches
        let index = meta?.index ?? value.index
        // A new search starts at the first match from the cursor onwards.
        if (query !== value.query) index = Math.max(0, matches.findIndex((m) => m.from >= tr.selection.from))
        return { query, matches, index: matches.length ? ((index % matches.length) + matches.length) % matches.length : 0 }
      },
    },
    props: {
      decorations(state) {
        const { matches, index } = key.getState(state)!
        return DecorationSet.create(state.doc, matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === index ? 'found current' : 'found' })))
      },
    },
  })],
})

export const findState = (editor: Editor) => key.getState(editor.state) ?? EMPTY

function reveal(editor: Editor) {
  const { matches, index } = findState(editor)
  const match = matches[index]
  if (!match) return
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return
    const { node } = editor.view.domAtPos(match.from)
    const element = node instanceof HTMLElement ? node : node.parentElement
    element?.scrollIntoView({ block: 'center' })
  })
}

export function setQuery(editor: Editor, query: string) {
  editor.view.dispatch(editor.state.tr.setMeta(key, { query }))
  reveal(editor)
}

export function step(editor: Editor, by: 1 | -1) {
  editor.view.dispatch(editor.state.tr.setMeta(key, { index: findState(editor).index + by }))
  reveal(editor)
}

export function replaceCurrent(editor: Editor, text: string) {
  const { matches, index } = findState(editor)
  const match = matches[index]
  if (!match) return
  const tr = editor.state.tr.insertText(text, match.from, match.to)
  tr.setSelection(TextSelection.create(tr.doc, match.from + text.length))
  // Move past what was just written, even when it contains the word searched for.
  const next = search(tr.doc, findState(editor).query).findIndex((m) => m.from >= match.from + text.length)
  editor.view.dispatch(tr.setMeta(key, { index: Math.max(0, next) }))
  reveal(editor)
}

// One transaction, so a single undo brings every word back.
export function replaceAll(editor: Editor, text: string) {
  const { matches } = findState(editor)
  const tr = editor.state.tr
  for (let i = matches.length - 1; i >= 0; i--) tr.insertText(text, matches[i].from, matches[i].to)
  if (matches.length) editor.view.dispatch(tr)
  return matches.length
}
