import { useEffect, useMemo, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { DEFAULT_UI, Doc, Board, BoardFull, Cast, DocMeta, Section, UpdateStatus, HomeData, Project, TrashData, Ui, bridge, store } from './lib/api'
import { createSaver } from './lib/saver.js'
import { Actions, Sidebar } from './components/Sidebar'
import { Page, insertAsset } from './components/Page'
import { Panel } from './components/Panel'
import { Home, HomeActions } from './components/Home'
import { Canvas } from './components/Canvas'
import { CastActions, CastList, CastPeek, Profile } from './components/Characters'
import { RelationMap } from './components/RelationMap'
import { Confirm, Question } from './components/Dialog'
import { UpdateOffer, UpdatePopup } from './components/UpdatePopup'
import { Trash } from './components/Trash'
import { Settings } from './components/Settings'
import { History } from './components/History'
import { Search } from './components/Search'
import { Drafts, moveToDraft } from './components/Drafts'
import { Navigation } from './components/Navigation'
import { ContextMenu } from './components/ContextMenu'
import { PageSetupDialog } from './components/PageSetup'
import { Hit, jumpToHit } from './editor/notes'
import { DEFAULT_PAGE, paper } from './lib/pages'
import { importImage, pickImages } from './lib/images'
import { pickWord, readWord } from './lib/word'
import type { FindRequest } from './components/FindBar'
import { Popover } from './components/ui'
import { Icon } from './components/icons'
import { count, errorText, setLanguage, systemLanguage, t } from './lib/i18n'

type SaveState = 'saved' | 'dirty' | 'error'
interface Toast { text: string; undo?: () => void }
// The characters screen that has taken the place of the page, if any.
interface People { view: 'list' | 'profile' | 'map'; id?: string }
const NO_CAST: Cast = { characters: [], relationships: [] }

export function App() {
  const [ui, setUiState] = useState<Ui | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [docs, setDocs] = useState<DocMeta[]>([])
  const [shelfPage, setShelfPage] = useState('home')
  const [home, setHome] = useState<HomeData | null>(null) // non-null while the Home screen is showing
  const [doc, setDoc] = useState<Doc | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [focus, setFocus] = useState(false)
  const [trash, setTrash] = useState<TrashData | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const editor = useRef<Editor | null>(null)
  const [liveEditor, setLiveEditor] = useState<Editor | null>(null)
  const [boards, setBoards] = useState<Board[]>([])
  const [board, setBoard] = useState<BoardFull | null>(null)
  const [cast, setCast] = useState<Cast>(NO_CAST)
  const [people, setPeople] = useState<People | null>(null)
  const peopleRef = useRef(people)
  peopleRef.current = people
  const [peek, setPeek] = useState(false) // never remembered: it opens only when asked for
  const peekRef = useRef(peek)
  peekRef.current = peek
  const [question, setQuestion] = useState<Question | null>(null)
  const [refsVersion, setRefsVersion] = useState(0)
  const [pen, setPen] = useState(false)
  const [find, setFind] = useState<FindRequest | null>(null)
  const findRef = useRef(find)
  findRef.current = find
  const [update, setUpdate] = useState<UpdateStatus | null>(null)
  const [dismissedUpdate, setDismissedUpdate] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const [noteFocus, setNoteFocus] = useState<string | null>(null)
  const [languages, setLanguages] = useState<string[]>([])
  const query = useRef('')
  const penRef = useRef(pen)
  penRef.current = pen
  const focusRef = useRef(focus)
  focusRef.current = focus
  const pendingHit = useRef<{ documentId: string; hit: Hit } | null>(null)
  const shortcuts = useRef({ note: () => {}, footnote: () => {}, search: () => {} })
  const uiRef = useRef<Ui>(DEFAULT_UI)

  const saver = useMemo(() => createSaver({
    save: (id: string, patch: object) => id.startsWith('board:') ? store.saveBoard(id.slice(6), patch)
      : id.startsWith('char:') ? store.saveCharacter(id.slice(5), patch).then(() => undefined)
      : store.saveDocument(id, patch),
    onState: (s: SaveState) => setSaveState(s),
    onSaved: (meta: DocMeta | undefined) => {
      if (!meta) return
      setDocs((all) => all.map((d) => d.id === meta.id ? meta : d))
      setDoc((current) => current?.id === meta.id ? { ...current, ...meta } : current)
    },
  }), [])

  const setUi = (patch: Partial<Ui>) => {
    uiRef.current = { ...uiRef.current, ...patch }
    setUiState(uiRef.current)
    bridge.writeUi(uiRef.current).catch(console.error)
  }
  const fail = (error: unknown) => setToast({ text: errorText(error) })

  // Every navigation goes through here: save first, then swap the page.
  const [draftsOpen, setDraftsOpen] = useState(false)
  const positions = useRef(new Map<string, { cursor: number; scroll: number }>())
  const sequence = useRef(0)
  async function requireSaved() {
    if (!(await saver.flush())) {
      throw new Error(t('Not saved yet, so the page is staying open.'))
    }
  }

  async function savedForAction() {
    try {
      await requireSaved()
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }

  function canSwitch(turn: number) {
    if (turn !== sequence.current) return false
    // A keystroke may have landed while the next screen was loading.
    if (saver.isDirty()) throw new Error(t('Not saved yet, so the page is staying open.'))
    const e = editor.current
    if (doc && e && !e.isDestroyed) {
      positions.current.set(doc.id, { cursor: e.state.selection.head, scroll: e.view.dom.closest('.scroller')?.scrollTop ?? 0 })
    }
    return true
  }

  async function openDocument(id: string | null) {
    const turn = ++sequence.current
    await requireSaved()
    const next = id ? await store.getDocument(id) : null
    if (!canSwitch(turn)) return
    displayDocument(next)
    return true
  }

  function displayDocument(next: Doc | null) {
    const id = next?.id ?? null
    if (id !== doc?.id) setFind(null)
    setDoc(next)
    setBoard(null)
    setPeople(null)
    setUi({ documentId: id })
    setHome(null)
    setTrash(null)
    setSearching(false)
  }

  async function openBoard(id: string) {
    const turn = ++sequence.current
    await requireSaved()
    const next = await store.getBoard(id)
    if (!canSwitch(turn)) return
    setFind(null)
    setDoc(null)
    setPeople(null)
    setBoard(next)
    return true
  }

  // Characters are read again each time, after what was typed has been saved.
  async function openPeople(next: People) {
    const turn = ++sequence.current
    await requireSaved()
    const projectId = uiRef.current.projectId!
    const data = await store.listCharacters(projectId)
    if (!canSwitch(turn)) return
    if (doc) saver.capture(doc.id)
    setCast(data)
    setFind(null)
    setFocus(false)
    setDoc(null)
    setBoard(null)
    setHome(null)
    setTrash(null)
    setSearching(false)
    setPeople(next)
    return true
  }

  async function showHome(turn?: number) {
    const [data, list] = await Promise.all([store.home(uiRef.current.documentId), store.listProjects()])
    if (turn !== undefined && !canSwitch(turn)) return
    setProjects(list)
    setHome(data)
    setTrash(null)
    setSearching(false)
  }
  const showTrash = async () => {
    await store.purgeExpired(uiRef.current.trashDays)
    setTrash(await store.trash())
    setToast(null)
  }

  // Leave the desk only once the page is safely on disk.
  async function goHome() {
    const turn = ++sequence.current
    await requireSaved()
    await showHome(turn)
    if (turn !== sequence.current) return
    setDoc(null) // reopening always reads the page fresh from storage
    setBoard(null)
    setPeople(null)
    setPeek(false)
    setFocus(false)
    setFind(null)
    setRenaming(null)
  }

  async function openProject(id: string, preferred?: string | null) {
    const turn = ++sequence.current
    await requireSaved()
    const [list, boards, cast, projects] = await Promise.all([
      store.listDocuments(id), store.listBoards(id), store.listCharacters(id), store.listProjects(),
    ])
    const first = list.find((d) => d.id === preferred && d.kind === 'document')
      ?? list.find((d) => d.kind === 'document' && d.area === 'manuscript') ?? list.find((d) => d.kind === 'document')
    const next = first ? await store.getDocument(first.id) : null
    if (!canSwitch(turn)) return
    setDocs(list)
    setBoards(boards)
    setCast(cast)
    setProjects(projects)
    setPeek(false)
    store.markOpened(id).catch(fail)
    setUi({ projectId: id })
    displayDocument(next)
  }

  async function newProject(title = t('Untitled Project')) {
    await requireSaved()
    const project = await store.createProject(title)
    await store.createDocument({ projectId: project.id, title: t('Chapter One') })
    setProjects(await store.listProjects())
    await openProject(project.id)
    return project
  }

  const booted = useRef(false)
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    ;(async () => {
      uiRef.current = { ...DEFAULT_UI, ...(await bridge.readUi()) }
      uiRef.current.language ??= systemLanguage()
      setLanguage(uiRef.current.language)
      setUiState(uiRef.current)
      let list = await store.listProjects()
      if (!list.length && !(await store.listDeletedProjects()).length) {
        const project = await store.createProject(t('My First Book'))
        const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
        await store.createDocument({
          projectId: project.id, title: t('A Quiet Beginning'),
          content: { type: 'doc', content: [
            p(t('This is your desk. Nothing here asks to be filled in, ticked off or formatted before you start.')),
            p(t('Press Focus when you want only the page. Everything you write is saved on this computer as you go.')),
            { type: 'horizontalRule', attrs: { variant: 'asterism' } },
            p('والكتابة بالعربية تأخذ اتجاهها من نفسها، فاكتب كما تشاء.'),
          ] },
        })
        list = await store.listProjects()
      }
      if (!list.length) list = [await store.createProject(t('My First Book'))]
      setProjects(list)
      const project = list.find((p) => p.id === uiRef.current.projectId) ?? list[0]
      await showHome()
    })().catch(fail)
  }, [])

  useEffect(() => {
    bridge.onFlush(() => {
      (document.activeElement as HTMLElement | null)?.blur()
      return saver.flush()
    })
    const flush = () => { saver.flush() }
    window.addEventListener('blur', flush)
    return () => window.removeEventListener('blur', flush)
  }, [saver])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (e.key === 'F11' || (e.ctrlKey && e.metaKey && e.code === 'KeyF')) { e.preventDefault(); bridge.fullScreen(); return }
      if (mod && e.shiftKey && e.code === 'KeyF') { e.preventDefault(); if (!peopleRef.current) { setPeek(false); setFocus((f) => !f) } }
      else if (mod && e.code === 'KeyS') { e.preventDefault(); saver.flush() }
      else if (mod && e.code === 'Backslash') { e.preventDefault(); setUi({ sidebar: !uiRef.current.sidebar }) }
      else if (mod && e.altKey && e.code === 'KeyM') { e.preventDefault(); shortcuts.current.note() }
      else if (mod && e.altKey && e.code === 'KeyF') { e.preventDefault(); shortcuts.current.footnote() }
      // Outside a text box, "select all" means the writing, never the menus around it.
      else if (mod && e.code === 'KeyA' && !(e.target as HTMLElement).closest?.('input, textarea, [contenteditable="true"]')) {
        e.preventDefault()
        if (editor.current && !editor.current.isDestroyed) editor.current.chain().focus().selectAll().run()
      }
      // In the page or on the canvas; the canvas listens for itself.
      else if (mod && !e.altKey && (e.code === 'KeyF' || e.code === 'KeyH') && editor.current && !editor.current.isDestroyed) {
        e.preventDefault()
        setFind((f) => ({ replace: e.code === 'KeyH', n: (f?.n ?? 0) + 1 }))
      }
      else if (mod && e.code === 'KeyK') { e.preventDefault(); shortcuts.current.search() }
      else if (e.key === 'Escape' && !document.querySelector('.veil')) {
        // One press leaves one thing: the highlighter, then focus, then full screen.
        if (findRef.current) setFind(null)
        else if (penRef.current) setPen(false)
        else if (peekRef.current) setPeek(false)
        else if (focusRef.current) setFocus(false)
        else bridge.fullScreen(false)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [saver])

  useEffect(() => { if (ui) document.documentElement.dataset.theme = ui.theme }, [ui?.theme])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => { bridge.spellLanguages().then(setLanguages); bridge.onFullScreen(setFull) }, [])

  function showNotes(id: string) {
    setNoteFocus(id)
    setFocus(false)
    setUi({ panel: 'notes' })
  }
  function addNote() {
    const e = editor.current
    if (!e) return
    if (e.state.selection.empty) return setToast({ text: t('Select the words your note is about first.') })
    const id = crypto.randomUUID()
    e.chain().setMark('comment', { id, note: '' }).run()
    showNotes(id)
  }
  function addFootnote() {
    const e = editor.current
    if (!e) return
    const pos = e.state.selection.to
    e.chain().insertContentAt(pos, { type: 'footnote', attrs: { text: '' } }).run()
    showNotes(`foot-${pos}`)
  }
  async function addReference(ref: { text?: string; assetId?: string }) {
    try {
      if (ref.assetId) await store.updateReference(ref.assetId, { inReference: true })
      else if (doc) await store.addSnippet({ projectId: doc.projectId, documentId: doc.id, text: ref.text! })
      setRefsVersion((v) => v + 1)
      setFocus(false)
      setUi({ panel: 'references' })
    } catch (e) { fail(e) }
  }
  function goToSource(documentId: string, text: string) {
    const hit: Hit = { kind: 'text', snippet: '', match: text.split('\n')[0], nth: 0 }
    if (doc?.id === documentId && editor.current) return jumpToHit(editor.current, hit)
    pendingHit.current = { documentId, hit }
    openDocument(documentId).catch(fail)
  }
  shortcuts.current = {
    note: addNote, footnote: addFootnote,
    search: () => { if (!searching) goHome().then(() => setSearching(true)).catch(fail) },
  }

  useEffect(() => {
    bridge.update.onStatus(setUpdate)
    bridge.update.status().then(setUpdate)
  }, [])
  async function installUpdate() {
    (document.activeElement as HTMLElement | null)?.blur()
    if (await saver.flush()) {
      setToast({ text: t('Closing to install the update. Habka will open again by itself.') })
      await bridge.update.install()
    }
    else setToast({ text: t('Not saved yet, so the update is waiting.') })
  }

  async function restoreBackup() {
    (document.activeElement as HTMLElement | null)?.blur()
    if (await saver.flush()) await bridge.backup.restore()
    else setToast({ text: t('Not saved yet, so nothing was restored.') })
  }
  // The open page is saved and closed first, so it cannot write over the version being restored.
  async function restoreVersion(revisionId: string) {
    if (!doc) return
    const id = doc.id
    setHistoryOpen(false)
    if (!(await saver.flush())) throw new Error(t('Not saved yet, so nothing was restored.'))
    setDoc(null)
    try {
      await new Promise((done) => setTimeout(done))
      await store.restoreRevision(id, revisionId)
    } finally {
      await openDocument(id)
      setDocs(await store.listDocuments(uiRef.current.projectId!))
    }
  }

  if (!ui) return null
  setLanguage(ui.language ?? 'en') // before anything below picks its words
  const toastView = toast && <div className="toast" role="alert"><span dir="auto">{toast.text}</span>{toast.undo && <button type="button" onClick={toast.undo}>{t('Undo')}</button>}<button type="button" aria-label={t('Dismiss')} onClick={() => setToast(null)}>×</button></div>

  const offer: UpdateOffer = { status: update, dismissed: dismissedUpdate, onDismiss: setDismissedUpdate, onInstall: () => { installUpdate().catch(fail) } }
  const settingsView = settingsOpen && (
    <Settings beforeBackup={requireSaved} ui={ui} setUi={setUi} languages={languages} update={update} onClose={() => {
      setSettingsOpen(false)
      if (trash) showTrash().catch(fail)
    }} onInstall={() => { installUpdate().catch(fail) }} onRestore={() => { restoreBackup().catch(fail) }} />
  )

  if (searching) {
    return (
      <>
        <Search initial={query.current} onQuery={(q) => { query.current = q }} onBack={() => { showHome().catch(fail) }}
          onOpen={(result, hit) => {
            if (result.kind === 'character') openProject(result.projectId).then(() => openPeople({ view: 'profile', id: result.documentId })).catch(fail)
            else { pendingHit.current = { documentId: result.documentId, hit: hit as Hit }; openProject(result.projectId, result.documentId).catch(fail) }
          }} />
        <ContextMenu onReference={addReference} color={ui.highlight} editor={null} onNote={addNote} onFootnote={addFootnote} />
        {toastView}
      </>
    )
  }

  if (trash) {
    const after = (work: Promise<unknown>) => { work.then(showTrash).catch(fail) }
    return (
      <>
        <Trash data={trash} days={ui.trashDays} onSettings={() => setSettingsOpen(true)}
          onPurge={(kind, id) => after({ project: store.purgeProject, board: store.purgeBoard, document: store.purgeDocument, character: store.purgeCharacter }[kind](id))}
          onEmpty={() => after(store.emptyTrash())} onBack={() => { showHome().catch(fail) }}
          onRestoreProject={(id) => after(store.restoreProject(id))} onRestoreDocument={(id) => after(store.restoreFromTrash(id))} onRestoreBoard={(id) => after(store.restoreBoard(id))} onRestoreCharacter={(id) => after(store.restoreCharacter(id))} />
        {settingsView}
        {toastView}
      </>
    )
  }

  if (home) {
    const reload = () => showHome()
    const homeActions: HomeActions = {
      navigate: setShelfPage,
      changeView: (shelfView) => setUi({ shelfView }),
      pin: (id, pinned) => { store.pinProject(id, pinned).then(reload).catch(fail) },
      move: (id, group) => { store.groupProject(id, group).then(reload).catch(fail) },
      saveGroup: async (id, name, members) => {
        const groupId = await store.saveGroup(id, name, members)
        await reload()
        setShelfPage(groupId)
      },
      deleteGroup: (id) => {
        store.deleteGroup(id).then(reload).then(() => setShelfPage('all')).catch(fail)
      },
      openDocument: (projectId, documentId) => { openProject(projectId, documentId).catch(fail) },
      openProject: (id) => { openProject(id, uiRef.current.documentId).catch(fail) },
      newProject: () => { newProject().then((p) => setRenaming(p.id)).catch(fail) },
      newDocument: async (projectId) => {
        try {
          await requireSaved()
          const created = await store.createDocument({ projectId, title: t('Untitled') })
          await openProject(projectId, created.id)
          setUi({ sidebar: true })
          setRenaming(created.id)
        } catch (e) { fail(e) }
      },
      rename: (id, title) => { store.renameProject(id, title).then(reload).catch(fail) },
      chooseCover: async (id) => {
        const [file] = await pickImages()
        if (!file) return
        try {
          await store.setProjectCover(id, (await importImage(id, file)).id)
          await reload()
        } catch (e) { fail(e) }
      },
      removeCover: (id) => { store.setProjectCover(id, null).then(reload).catch(fail) },
      coverStyle: (id, style) => { store.setProjectCoverStyle(id, style).then(reload).catch(fail) },
      remove: async (id, title) => {
        try {
          await store.deleteProject(id)
          await reload()
          setToast({ text: t('Deleted “{name}”', { name: title }), undo: () => { store.restoreProject(id).then(reload).then(() => setToast(null)).catch(fail) } })
        } catch (e) { fail(e) }
      },
    }
    return (
      <>
        <Home page={shelfPage} view={ui.shelfView ?? 'grid'} sort={ui.shelfSort} onSort={(shelfSort) => setUi({ shelfSort })} offer={offer} data={home} actions={homeActions} full={full} onSearch={() => setSearching(true)} onSettings={() => setSettingsOpen(true)} theme={ui.theme} onTrash={() => { showTrash().catch(fail) }} onFullScreen={() => bridge.fullScreen()} onTheme={() => setUi({ theme: ui.theme === 'light' ? 'dark' : 'light' })} />
        {settingsView}
        {toastView}
      </>
    )
  }

  const project = projects.find((p) => p.id === ui.projectId)
  if (!project) return null
  const refresh = async () => setDocs(await store.listDocuments(uiRef.current.projectId!))

  const shows = (section: Section) => Boolean(project.sections?.includes(section))
  const reloadCast = async () => setCast(await store.listCharacters(project.id))
  // Save what was typed first, so a later write cannot undo the change.
  const castWork = (work: () => Promise<unknown>) => { requireSaved().then(work).then(reloadCast).catch(fail) }
  const newCharacter = async () => {
    try {
      await requireSaved()
      const created = await store.createCharacter(project.id, '')
      await openPeople({ view: 'profile', id: created.id })
    } catch (e) { fail(e) }
  }
  const castActions: CastActions = {
    open: (id) => { openPeople({ view: 'profile', id }).catch(fail) },
    list: () => { openPeople({ view: 'list' }).catch(fail) },
    map: () => { openPeople({ view: 'map' }).catch(fail) },
    create: () => { newCharacter() },
    change: (id, patch) => {
      setCast((c) => ({ ...c, characters: c.characters.map((x) => x.id === id ? { ...x, ...patch } : x) }))
      saver.change(`char:${id}`, patch)
    },
    move: (id, direction) => castWork(() => store.moveCharacter(id, direction)),
    remove: (id) => castWork(async () => {
      const name = cast.characters.find((c) => c.id === id)?.name || t('Unnamed')
      await store.deleteCharacter(id)
      if (peopleRef.current?.id === id) setPeople({ view: 'list' })
      setToast({ text: t('Deleted “{name}”', { name }), undo: () => { castWork(() => store.restoreCharacter(id)); setToast(null) } })
    }),
    link: (input) => castWork(() => store.createRelationship(input)),
    saveLink: (id, input) => castWork(() => store.saveRelationship(id, input)),
    unlink: (link) => castWork(async () => {
      await store.deleteRelationship(link.id)
      setToast({ text: t('Relationship deleted'), undo: () => { castWork(() => store.createRelationship(link)); setToast(null) } })
    }),
    fail: (text) => setToast({ text }),
  }

  // Sections were added or emptied: read everything again and leave a screen that no longer exists.
  const refreshSections = async () => {
    const list = await store.listProjects()
    const sections = list.find((p) => p.id === project.id)?.sections ?? []
    const pages = await store.listDocuments(project.id)
    setProjects(list)
    setDocs(pages)
    setBoards(await store.listBoards(project.id))
    await reloadCast()
    if (!sections.includes('characters')) setPeek(false)
    const gone = (people && !sections.includes('characters')) || (board && !sections.includes('canvas'))
      || (doc && doc.area !== 'manuscript' && !sections.includes(doc.area))
    if (gone) await openDocument(pages.find((d) => d.kind === 'document' && d.area === 'manuscript')?.id ?? null)
  }
  const toggleSection = async (section: Section) => {
    try {
      if (!shows(section)) {
        await requireSaved()
        await store.addSection(project.id, section)
        await refreshSections()
        if (section === 'characters') await openPeople({ view: 'list' })
        return
      }
      const remove = async () => {
        (document.activeElement as HTMLElement | null)?.blur()
        if (!(await saver.flush())) throw new Error(t('Not saved yet, so nothing was removed.'))
        const n = await store.removeSection(project.id, section)
        await refreshSections()
        if (n) setToast({ text: t('Section removed. What was in it is in the Trash.') })
      }
      const n = await store.sectionContents(project.id, section)
      if (!n) return await remove()
      const name = t({ characters: 'Characters', notes: 'Project notes', research: 'Research', canvas: 'Canvas' }[section])
      setQuestion({
        title: t('Remove “{name}”?', { name }), yes: t('Remove section'), run: () => { remove().catch(fail) },
        body: t('This section has {n} in it. Removing it moves them to the Trash, where you can restore them.', { n: count(n, 'item') }),
      })
    } catch (e) { fail(e) }
  }

  const actions: Actions = {
    openDrafts: () => setDraftsOpen(true),
    toggleSection: (section) => { toggleSection(section) },
    setPeek: (on) => { if (!on) setPeek(false); store.setCharacterPeek(project.id, on).then(async () => setProjects(await store.listProjects())).catch(fail) },
    openCast: castActions.list,
    openMap: castActions.map,
    newCharacter: castActions.create,
    openCharacter: castActions.open,
    goHome: () => { goHome().catch(fail) },
    goTrash: () => { goHome().then(showTrash).catch(fail) },
    goSearch: () => shortcuts.current.search(),
    openBoard: (id) => { if (id !== board?.id) openBoard(id).catch(fail) },
    newBoard: async () => {
      try {
        await requireSaved()
        const created = await store.createBoard(project.id, t('Untitled canvas'))
        setBoards(await store.listBoards(project.id))
        await openBoard(created.id)
        setRenaming(created.id)
      } catch (e) { fail(e) }
    },
    renameBoard: (id, title) => {
      saver.change(`board:${id}`, { title })
      setBoards((all) => all.map((b) => b.id === id ? { ...b, title } : b))
      setBoard((b) => b?.id === id ? { ...b, title } : b)
      saver.flush()
    },
    removeBoard: async (id) => {
      if (!(await savedForAction())) return
      await store.deleteBoard(id)
      setBoards(await store.listBoards(project.id))
      if (board?.id === id) await openDocument(docs.find((d) => d.kind === 'document')?.id ?? null)
      setToast({ text: t('Canvas moved to Trash'), undo: () => { store.restoreBoard(id).then(() => store.listBoards(project.id)).then(setBoards).then(() => setToast(null)).catch(fail) } })
    },
    place: (id, targetId) => { store.placeDocument(id, targetId).then(refresh).catch(fail) },
    openProject: (id) => { openProject(id).catch(fail) },
    newProject: () => { newProject().then((p) => setRenaming(p.id)).catch(fail) },
    renameProject: (title) => { store.renameProject(project.id, title).then(async () => setProjects(await store.listProjects())).catch(fail) },
    deleteProject: async () => {
      if (!(await savedForAction())) return
      await store.deleteProject(project.id)
      const list = await store.listProjects()
      setProjects(list)
      if (list[0]) await openProject(list[0].id)
      else await newProject()
      setToast({ text: t('Deleted “{name}”', { name: project.title }), undo: () => actions.restoreProject(project.id) })
    },
    restoreProject: async (id) => { await store.restoreProject(id); setProjects(await store.listProjects()); await openProject(id); setToast(null) },
    open: (id) => { if (id !== doc?.id) openDocument(id).catch(fail) },
    create: async (area, kind, parentId = null) => {
      try {
        await requireSaved()
        const created = await store.createDocument({ projectId: project.id, area, kind, parentId, title: t(kind === 'section' ? 'New Section' : 'Untitled') })
        await refresh()
        if (kind === 'document') await openDocument(created.id)
        setRenaming(created.id)
      } catch (e) { fail(e) }
    },
    rename: async (id, title) => {
      saver.change(id, { title })
      setDocs((all) => all.map((d) => d.id === id ? { ...d, title } : d))
      setDoc((c) => c?.id === id ? { ...c, title } : c)
      await saver.flush()
    },
    importWord: async (area) => {
      try {
        let first: string | null = null, skipped = 0
        const failed: string[] = []
        for (const file of await pickWord()) {
          try {
            const page = await readWord(project.id, file)
            await requireSaved()
            const created = await store.createDocument({ projectId: project.id, area, title: page.title, content: page.content })
            first ??= created.id
            skipped += page.skipped
          } catch (e) { failed.push(`${file.name}: ${(e as Error).message}`) }
        }
        await refresh()
        if (first) await openDocument(first)
        if (failed.length) setToast({ text: t('Could not import {list}', { list: failed.join(' · ') }) })
        else if (skipped) setToast({ text: t('Imported. {n} picture(s) in an unsupported format were left out.', { n: skipped }) })
      } catch (e) { fail(e) }
    },
    move: (id, direction) => { store.moveDocument(id, direction).then(refresh).catch(fail) },
    setParent: (id, parentId) => { store.setParent(id, parentId).then(refresh).catch(fail) },
    duplicate: async (id) => {
      if (!(await savedForAction())) return
      const copy = await store.duplicateDocument(id, t('{name} (new draft)', { name: docs.find((d) => d.id === id)?.title ?? '' }))
      await refresh()
      await openDocument(copy.id).catch(fail)
    },
    remove: async (id) => {
      if (!(await savedForAction())) return
      const title = docs.find((d) => d.id === id)?.title
      const ids = await store.deleteDocument(id)
      const list = await store.listDocuments(project.id)
      setDocs(list)
      if (doc && ids.includes(doc.id)) await openDocument(list.find((d) => d.kind === 'document')?.id ?? null)
      setToast({ text: t('Deleted “{name}”', { name: title ?? '' }), undo: () => actions.restore(ids) })
    },
    restore: async (ids) => { await store.restoreDocuments(ids); await refresh(); setToast(null) },
  }

  const toggleTheme = () => setUi({ theme: ui.theme === 'light' ? 'dark' : 'light' })
  const AREA_NAMES = { manuscript: 'Chapters', notes: 'Project notes', research: 'Research' }
  const setup = { ...DEFAULT_PAGE, ...ui.pages[project.id] }
  const [across, down] = setup.landscape ? [paper(setup).height, paper(setup).width] : [paper(setup).width, paper(setup).height]
  const sheet = setup.sheet ? { width: `${across}mm`, minHeight: `${down}mm`, padding: `${setup.marginY}mm ${setup.marginX}mm` } : null

  async function exportAs(format: 'pdf' | 'docx' | 'html') {
    if (!doc || !editor.current) return
    try {
      if (!(await saver.flush())) throw new Error(t('Save failed, so nothing was exported.'))
      const path = await bridge.export({ id: doc.id, format, bodyHtml: editor.current.getHTML(), font: ui!.font, paragraphStyle: ui!.paragraphStyle,
        page: { ...setup, width: paper(setup).width, height: paper(setup).height } })
      if (path) setToast({ text: t('Exported to {path}', { path }) })
    } catch (e) { fail(e) }
  }

  const canPeek = shows('characters') && Boolean(project.characterPeek) && !people && !board
  const togglePeek = () => {
    if (!peek) { setUi({ panel: null }); requireSaved().then(reloadCast).catch(fail) }
    setPeek(!peek)
  }
  const person = people?.view === 'profile' ? cast.characters.find((c) => c.id === people.id) : undefined
  const projectWords = docs.filter((d) => d.area === 'manuscript').reduce((n, d) => n + d.wordCount, 0)
  return (
    <div className={`app ${focus ? 'focus' : ''}`}
      style={{ '--page-font': `'${ui.font}', 'Amiri', serif`, '--page-size': `${ui.fontSize}px`, '--page-leading': ui.lineHeight, '--measure': `${ui.measure}ch` } as React.CSSProperties}>
      <Sidebar hidden={!ui.sidebar || focus} foot={{ theme: ui.theme, full, offer, onSettings: () => setSettingsOpen(true), onTheme: toggleTheme, onFullScreen: () => bridge.fullScreen() }} boards={boards} boardId={board?.id ?? null} characters={cast.characters} people={people} projects={projects} project={project} docs={docs} currentId={doc?.id ?? null} renaming={renaming} setRenaming={setRenaming} actions={actions} width={ui.sidebarWidth} onResize={(sidebarWidth) => setUi({ sidebarWidth })} />
      <main>
        <header className="topbar">
          <button type="button" className="tool" title={t('Show or hide contents (Ctrl/⌘ \\)')} aria-label={t('Toggle sidebar')} onClick={() => setUi({ sidebar: !ui.sidebar })}><Icon name="sidebar" /></button>
          {(!ui.sidebar) && <button type="button" className="tool" title={t('Back to Library')} aria-label={t('Back to Library')} onClick={actions.goHome}><Icon name="library" /></button>}
          <Navigation key={project.id} fail={fail}
            current={doc ? { view: 'page', id: doc.id } : board ? { view: 'board', id: board.id }
              : people?.view === 'profile' ? { view: 'profile', id: people.id! } : people ? { view: people.view } : null}
            available={v => v.view === 'page' ? docs.some(d => d.id === v.id)
              : v.view === 'board' ? shows('canvas') && boards.some(b => b.id === v.id)
              : shows('characters') && (v.view !== 'profile' || cast.characters.some(c => c.id === v.id))}
            open={v => v.view === 'page' ? openDocument(v.id) : v.view === 'board' ? openBoard(v.id)
              : openPeople({ view: v.view, id: v.id })} />
          <span className="crumb">
            {people ? <>{t('Characters')}{person && <> / <bdi>{person.name || t('Unnamed')}</bdi></>}{people.view === 'map' && <> / {t('Relationship map')}</>}</>
              : board ? <>{t('Canvas')} / <bdi>{board.title}</bdi></> : doc ? <>{t(AREA_NAMES[doc.area])} / <bdi>{doc.title}</bdi></> : null}
          </span>
          <span className="spacer" />
          {!people && <>
          <button type="button" className="tool" title={t('Find and replace in this page (Ctrl/⌘ F)')} aria-label={t('Find in page')} disabled={!doc}
            onClick={() => setFind((f) => ({ replace: false, n: (f?.n ?? 0) + 1 }))}><Icon name="search" /></button>
          <button type="button" className="tool" title={t('Earlier versions of this page')} aria-label={t('Earlier versions')} disabled={!doc} onClick={() => { requireSaved().then(() => setHistoryOpen(true)).catch(fail) }}><Icon name="history" /></button>
          <button type="button" className="tool" title={t('Focus mode (Ctrl/⌘ Shift F)')} aria-label={t('Focus mode')} onClick={() => { setPeek(false); setFocus(true) }}><Icon name="focus" /></button>
          {canPeek && <button type="button" className={`tool ${peek ? 'on' : ''}`} title={t('Characters beside the page')} aria-label={t('Characters beside the page')} aria-pressed={peek} onClick={togglePeek}><Icon name="people" /></button>}
          <button type="button" className="tool" title={t('Details and references')} aria-label={t('Toggle details and references')} onClick={() => { setPeek(false); setUi({ panel: ui.panel ? null : 'references' }) }}><Icon name="panel" /></button>
          </>}
          {!ui.sidebar && <>
            <UpdatePopup offer={offer}><button type="button" className="tool" title={t('Settings')} aria-label={t('Settings')} onClick={() => setSettingsOpen(true)}><Icon name="settings" /></button></UpdatePopup>
            <button type="button" className="tool" title={t('Light or dark')} aria-label={t('Toggle theme')} onClick={toggleTheme}><Icon name={ui.theme === 'light' ? 'moon' : 'sun'} /></button>
            <button type="button" className="tool" title={t(full ? 'Leave full screen (Esc)' : 'Full screen (F11)')} aria-label={t('Full screen')} onClick={() => bridge.fullScreen()}><Icon name={full ? 'exitscreen' : 'fullscreen'} /></button>
          </>}
          {!people && <Popover className="export" label={t('Export')} title={t('Export this page')} align="right">
            {(close) => <>
              {(['pdf', 'docx', 'html'] as const).map((f) => <button type="button" key={f} disabled={!doc} onClick={() => { close(); exportAs(f) }}>{t({ pdf: 'PDF', docx: 'Word (.docx)', html: 'Web page (.html)' }[f])}</button>)}
              <hr />
              <button type="button" onClick={() => { close(); setSetupOpen(true) }}>{t('Page setup…')}</button>
            </>}
          </Popover>}
        </header>

        {people?.view === 'map' ? (
          <RelationMap key={project.id} cast={cast} theme={ui.theme} actions={castActions} />
        ) : people ? (
          person ? <Profile key={person.id} character={person} cast={cast} actions={castActions} />
            : <CastList cast={cast} view={ui.castView ?? 'list'} onView={(castView) => setUi({ castView })} actions={castActions} />
        ) : board ? (
          <Canvas key={board.id} board={board} docs={docs} theme={ui.theme} onError={(text) => setToast({ text })}
            onOpenPage={(id) => openDocument(id).catch(fail)}
            onChange={(data) => saver.change(`board:${board.id}`, { data })} />
        ) : doc ? (
          <Page find={find} onFindClose={() => setFind(null)} key={doc.id} doc={doc} ui={ui} sheet={sheet} onNote={addNote} onFootnote={addFootnote}
            pen={pen} onPen={(color) => { if (color) setUi({ highlight: color }); setPen(color !== null) }} onError={(text) => setToast({ text })}
            onChange={(patch) => saver.change(doc.id, patch)}
            onReady={(e) => {
              if (!e) saver.capture(doc.id)
              editor.current = e
              setLiveEditor(e)
              const position = positions.current.get(doc.id)
              if (e && position && pendingHit.current?.documentId !== doc.id) {
                e.commands.setTextSelection(Math.min(position.cursor, e.state.doc.content.size))
                const scroller = e.view.dom.closest('.scroller')
                if (scroller) scroller.scrollTop = position.scroll
              }
              const pending = pendingHit.current
              if (e && pending?.documentId === doc.id) setTimeout(() => {
                pendingHit.current = null
                if (!e.isDestroyed) jumpToHit(e, pending.hit)
              }, 80)
            }} />
        ) : (
          <div className="blank"><p>{t('An empty desk.')}</p><button type="button" onClick={() => actions.create('manuscript', 'document')}>{t('Start a new page')}</button></div>
        )}

        <footer className="status">
          <span className={`save ${saveState}`} role="status">{t({ saved: 'Saved', dirty: 'Saving…', error: 'Not saved. Retrying; keep the app open.' }[saveState])}</span>
          <span className="spacer" />
          {doc && <><span>{count(doc.wordCount, 'word')}</span><span>{t('{n} min read', { n: Math.max(1, Math.round(doc.wordCount / 220)) })}</span></>}
          {pen && <button type="button" onClick={() => setPen(false)}>{t('Highlighter on · Esc to stop')}</button>}
          {focus && canPeek && <button type="button" onClick={togglePeek}>{t('Characters')}</button>}
          {focus && <button type="button" onClick={() => setFocus(false)}>{t('Leave focus (Esc)')}</button>}
        </footer>
      </main>
      {peek && canPeek && <CastPeek cast={cast} onOpen={castActions.open} onClose={() => setPeek(false)} />}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
      {ui.panel && !focus && !people && <Panel refsVersion={refsVersion} onSource={goToSource} editor={liveEditor} noteFocus={noteFocus} tab={ui.panel} setTab={(panel) => setUi({ panel })} doc={doc} projectId={project.id} projectWords={projectWords} docs={docs} openPage={actions.open}
        onMeta={(patch) => { if (!doc) return; saver.change(doc.id, patch); setDoc({ ...doc, ...patch }); saver.flush() }}
        onInsert={(asset) => editor.current && insertAsset(editor.current, asset)} onError={(text) => setToast({ text })} />}
      {settingsView}
      {historyOpen && doc && <History documentId={doc.id} onClose={() => setHistoryOpen(false)} onError={(text) => setToast({ text })}
        onRestore={(revisionId) => { restoreVersion(revisionId).catch(fail) }} />}
      {setupOpen && <PageSetupDialog value={setup} onClose={() => setSetupOpen(false)} onChange={(next) => setUi({ pages: { ...ui.pages, [project.id]: next } })} />}
      {draftsOpen && <Drafts key={project.id} projectId={project.id} editor={doc ? liveEditor : null}
        close={() => setDraftsOpen(false)} fail={fail} />}
      <ContextMenu onDraft={doc && liveEditor ? () => {
        moveToDraft(liveEditor, project.id, doc.id).then(text => setToast({ text })).catch(fail)
      } : undefined} onReference={addReference} color={ui.highlight} editor={liveEditor && !liveEditor.isDestroyed ? liveEditor : null} onNote={addNote} onFootnote={addFootnote} />
      {toastView}
    </div>
  )
}
