import { useEffect, useState } from 'react'
import { Asset, DocMeta, Snippet, assetUrl, store } from '../lib/api'
import { importImage, pickImages } from '../lib/images'
import { Select } from './ui'
import { Notes } from './Notes'
import type { Editor } from '@tiptap/react'

const TYPES = ['Chapter', 'Essay', 'Story', 'Poem', 'Letter', 'Journal', 'Note', 'Research']
const STATUSES = ['Idea', 'Draft', 'Revising', 'Final']
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function Panel({ tab, setTab, doc, projectId, projectWords, onMeta, onInsert, onError, editor, noteFocus, refsVersion, onSource }: {
  refsVersion: number; onSource: (documentId: string, text: string) => void
  editor: Editor | null; noteFocus: string | null
  tab: 'details' | 'notes' | 'references'; setTab: (t: 'details' | 'notes' | 'references') => void
  doc: DocMeta | null; projectId: string; projectWords: number
  onMeta: (patch: { docType?: string; status?: string }) => void
  onInsert: (asset: Asset) => void; onError: (m: string) => void
}) {
  const [refs, setRefs] = useState<Asset[]>([])
  const [viewing, setViewing] = useState<Asset | null>(null)
  const [snippets, setSnippets] = useState<Snippet[]>([])
  const load = () => { store.listReferences(projectId).then(setRefs); store.listSnippets(projectId).then(setSnippets) }
  useEffect(() => { load(); setViewing(null) }, [projectId, refsVersion])

  async function add(files: File[]) {
    for (const file of files) {
      try { await importImage(projectId, file, true) }
      catch (e) { onError(`Could not add ${file.name}: ${(e as Error).message}`) }
    }
    load()
  }

  return (
    <aside className="panel" onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); setTab('references'); add([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))) }}>
      <div className="tabs" role="tablist">
        {(['details', 'notes', 'references'] as const).map((t) => (
          <button type="button" role="tab" key={t} aria-selected={tab === t} onClick={() => setTab(t)}>{{ details: 'Details', notes: 'Notes', references: 'References' }[t]}</button>
        ))}
      </div>
      {tab === 'details' && (doc ? (
        <dl>
          <dt>Type</dt><dd><Select title="Type" value={doc.docType} options={TYPES.map((t): [string, string] => [t, t])} onChange={(docType) => onMeta({ docType })} /></dd>
          <dt>Status</dt><dd><Select title="Status" value={doc.status} options={STATUSES.map((t): [string, string] => [t, t])} onChange={(status) => onMeta({ status })} /></dd>
          <dt>Words</dt><dd>{doc.wordCount.toLocaleString()}</dd>
          <dt>Characters</dt><dd>{doc.charCount.toLocaleString()}</dd>
          <dt>Created</dt><dd>{date(doc.createdAt)}</dd>
          <dt>Modified</dt><dd>{date(doc.updatedAt)}</dd>
          <dt>Manuscript</dt><dd>{projectWords.toLocaleString()} words</dd>
        </dl>
      ) : <p className="hint">Open a page to see its details.</p>)}
      {tab === 'notes' && (doc && editor && !editor.isDestroyed ? <Notes key={doc.id} editor={editor} focus={noteFocus} /> : <p className="hint">Open a page to see its notes.</p>)}
      {tab === 'references' && (
        <div className="refs">
          <button type="button" className="add" onClick={async () => add(await pickImages())}>Add images</button>
          {snippets.map((s) => (
            <div className="snip" key={s.id}>
              <blockquote dir="auto">{s.text}</blockquote>
              <div>
                {s.documentId && <button type="button" dir="auto" onClick={() => onSource(s.documentId!, s.text)}>From {s.title}</button>}
                <button type="button" onClick={async () => { await store.removeSnippet(s.id); load() }}>Remove</button>
              </div>
            </div>
          ))}
          {!refs.length && !snippets.length && <p className="hint">Keep faces, places, moods and passages beside your writing. Drop images here, or right-click in the page.</p>}
          {refs.map((r) => (
            <figure key={r.id}>
              <button type="button" className="thumb" onClick={() => setViewing(r)}><img src={assetUrl(r.id)} alt={r.caption || r.name} /></button>
              <input dir="auto" defaultValue={r.caption} placeholder="Add a caption" aria-label="Caption"
                onBlur={(e) => store.updateReference(r.id, { caption: e.target.value })} />
              <div>
                {doc && <button type="button" onClick={() => onInsert(r)}>Place in page</button>}
                <button type="button" onClick={async () => { await store.updateReference(r.id, { inReference: false }); load() }}>Remove</button>
              </div>
            </figure>
          ))}
        </div>
      )}
      {viewing && <div className="lightbox" onClick={() => setViewing(null)}><img src={assetUrl(viewing.id)} alt={viewing.name} /></div>}
    </aside>
  )
}
