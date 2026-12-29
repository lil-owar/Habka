import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { Selection } from '@tiptap/pm/state'
import { Slice } from '@tiptap/pm/model'
import { Draft, store } from '../lib/api'
import { t } from '../lib/i18n'
import { Dialog, Confirm } from './Dialog'

// Persist the formatted selection before cutting. An intervening edit or navigation
// turns this into a copy, never a cut of the new selection.
export async function moveToDraft(editor: Editor, projectId: string, documentId: string) {
  const { doc, selection } = editor.state
  const { from, to } = selection
  const text = doc.textBetween(from, to, '\n')
  let safe = !!text.trim()
  doc.nodesBetween(from, to, node => {
    if ((node.isLeaf && !node.isText && node.type.name !== 'hardBreak') ||
        node.marks.some(mark => mark.type.name === 'comment')) safe = false
  })
  if (!safe) return t('Select text without images, notes or footnotes.')
  await store.addDraft({ projectId, documentId, text, fragment: selection.content().toJSON() })
  if (editor.isDestroyed || editor.state.doc !== doc || !selection.eq(editor.state.selection) ||
      !editor.commands.deleteSelection()) return t('Draft saved. The original was left unchanged.')
  editor.commands.focus()
  return t('Moved to draft')
}

export function Drafts({ projectId, editor, close, fail }: {
  projectId: string; editor: Editor | null; close: () => void; fail: (err: unknown) => void
}) {
  const [items, setItems] = useState<Draft[] | null>(null)
  const [removing, setRemoving] = useState<Draft | null>(null)
  useEffect(() => {
    store.listDrafts(projectId).then(setItems).catch(err => { close(); fail(err) })
  }, [projectId])

  function insert(item: Draft) {
    if (!editor || editor.isDestroyed) return
    try {
      const { state, view } = editor
      const slice = Slice.fromJSON(state.schema, item.fragment)
      // Never overwrite a selection left on the page when the drawer opened.
      const at = state.selection.to
      const tr = state.tr.replaceRange(at, at, slice)
      tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(at)), -1))
      view.dispatch(tr.scrollIntoView())
      close()
      editor.commands.focus()
    } catch (err) { fail(err) }
  }

  return <Dialog title={t('Draft')} onClose={close}>
    {items?.length === 0 && <p>{t('Select text and right-click to move it here.')}</p>}
    {!!items?.length && !editor && <p>{t('Open a page to insert text.')}</p>}
    {items?.map(item => <article className="draft-item" key={item.id}>
      <small dir="auto">{item.title || t('Untitled')}</small>
      <p dir="auto">{item.text}</p>
      <div className="actions">
        <button type="button" className="text-action quiet" onClick={() => setRemoving(item)}>{t('Delete')}</button>
        {editor && <button type="button" className="text-action strong" onClick={() => insert(item)}>{t('Insert at cursor')}</button>}
      </div>
    </article>)}
    {removing && <Confirm onClose={() => setRemoving(null)} question={{
      title: t('Delete'), body: t('Delete this passage permanently?'), yes: t('Delete'),
      run: () => store.removeDraft(projectId, removing.id)
        .then(() => setItems(list => list?.filter(item => item.id !== removing.id) ?? null)).catch(fail),
    }} />}
  </Dialog>
}
