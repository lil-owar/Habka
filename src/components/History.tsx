import { useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { extensions } from '../editor/extensions'
import { Revision, store } from '../lib/api'
import { when } from '../lib/date'
import { Dialog } from './Dialog'
import { count, errorText, t } from '../lib/i18n'

function Preview({ content }: { content: object }) {
  const editor = useEditor({ extensions, content, editable: false, textDirection: 'auto', editorProps: { attributes: { class: 'prose' } } })
  return <EditorContent editor={editor} />
}

export function History({ documentId, onClose, onRestore, onError }: {
  documentId: string; onClose: () => void; onRestore: (revisionId: string) => void; onError: (message: string) => void
}) {
  const [list, setList] = useState<Revision[] | null>(null)
  const [shown, setShown] = useState<{ id: string; title: string; content: object } | null>(null)
  const show = (id: string) => { store.getRevision(documentId, id).then(setShown).catch((e) => onError(errorText(e))) }

  useEffect(() => {
    store.listRevisions(documentId).then((all) => { setList(all); if (all[0]) show(all[0].id) }).catch((e) => onError(errorText(e)))
  }, [documentId])

  return (
    <Dialog title={t('Earlier versions')} onClose={onClose} wide>
      {list && !list.length && <p>{t('No earlier versions yet. One is kept when you change a page, at most every ten minutes.')}</p>}
      {!!list?.length && (
        <div className="history">
          <ul>
            {list.map((r) => (
              <li key={r.id}>
                <button type="button" className={shown?.id === r.id ? 'on' : ''} onClick={() => show(r.id)}>
                  <strong>{t('Before {when}', { when: when(r.createdAt) })}</strong>
                  <small>{count(r.words, 'word')}</small>
                  <span dir="auto">{r.preview || t('Empty page')}</span>
                </button>
              </li>
            ))}
          </ul>
          <article className="page">
            {shown && <>
              <h3 dir="auto">{shown.title}</h3>
              <Preview key={shown.id} content={shown.content} />
            </>}
          </article>
        </div>
      )}
      {shown && <div className="actions">
        <span className="hint">{t('Your current page is kept as a version too.')}</span>
        <button type="button" className="text-action strong" onClick={() => onRestore(shown.id)}>{t('Restore this version')}</button>
      </div>}
    </Dialog>
  )
}
