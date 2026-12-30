export type Area = 'manuscript' | 'notes' | 'research'
export interface Project { id: string; title: string; sections?: Section[]; characterPeek?: boolean }
// The manuscript is always there; these are added and removed per project.
export type Section = 'characters' | 'notes' | 'research' | 'canvas'
export interface Character {
  id: string; projectId: string; name: string; alias: string; role: string; summary: string
  portraitId: string | null; tags: string[]; fields: Record<string, string>
  position: number; x: number | null; y: number | null; createdAt: string; updatedAt: string
}
export interface Relationship { id: string; projectId: string; fromId: string; toId: string; type: string; description: string; directed: boolean }
export interface Cast { characters: Character[]; relationships: Relationship[] }
export type LinkInput = { fromId: string; toId: string; type: string; description: string; directed: boolean }
export interface DocMeta {
  id: string; projectId: string; parentId: string | null; kind: 'document' | 'section'; area: Area
  title: string; docType: string; status: string; wordCount: number; charCount: number
  position: number; createdAt: string; updatedAt: string
}
export interface Doc extends DocMeta { content: object }
export interface Asset { id: string; name: string; caption: string; width: number; height: number }

export interface ProjectGroup { id: string; name: string }
export interface ProjectDetails { title: string; bookType: string; genres: string[] }
export interface ShelfProject extends Project, ProjectDetails { pinned: number; openedAt: string | null; groupId: string | null; coverId: string | null; coverStyle: string | null; pages: number; words: number; updatedAt: string }
export interface RecentDoc extends DocMeta { projectTitle: string }
export interface HomeData { groups: ProjectGroup[]; projects: ShelfProject[]; resume: (RecentDoc & { excerpt: string }) | null; recent: RecentDoc[] }

export interface TrashData {
  boards: { id: string; title: string; projectTitle: string; deletedAt: string }[]
  projects: (Project & { deletedAt: string })[]
  documents: (RecentDoc & { deletedAt: string; pagesInside: number })[]
  characters: { id: string; name: string; projectTitle: string; deletedAt: string }[]
}

export type SearchHit = import('../editor/notes').Hit | { kind: 'field'; field: string; snippet: string; match: string; nth: number }
// `documentId` is the character's id when the result is a character.
export interface SearchResult { kind: Area | 'character'; documentId: string; projectId: string; title: string; projectTitle: string; hits: SearchHit[] }
export interface ContextInfo { x: number; y: number; misspelled: string; suggestions: string[]; editable: boolean; canCut: boolean; canCopy: boolean; canPaste: boolean }

export interface Board { id: string; title: string }
export interface BoardFull extends Board { projectId: string; data: { nodes: any[]; edges: any[]; viewport?: { x: number; y: number; zoom: number } } }
export interface Draft { id: string; title: string; text: string; fragment: object }
export interface Snippet { id: string; text: string; documentId: string | null; title: string | null }

export interface UpdateStatus { state: 'unsupported' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error'; version: string; next?: string; percent?: number; notes?: string }

export interface Revision { id: string; createdAt: string; title: string; words: number; preview: string }
export interface BackupInfo { verified: boolean; folder: string; createdAt: string; projects: number; pages: number }

interface Bridge {
  backup: {
    cleanup(): Promise<number | null>
    pickFolder(): Promise<string | null>
    now(): Promise<string | null>
    status(): Promise<{ lastAuto: number | null; error: string | null }>
    run(): Promise<string | null>
    choose(): Promise<BackupInfo | null>
    restore(): Promise<void>
  }
  update: { status(): Promise<UpdateStatus>; check(): Promise<void>; download(): Promise<void>; install(): Promise<void>; onStatus(handler: (s: UpdateStatus) => void): void }
  store: {
    saveGroup(id: string | null, name: string, members: string[]): Promise<string>
    deleteGroup(id: string): Promise<void>
    groupProject(id: string, group: string | null): Promise<void>
    pinProject(id: string, pinned: boolean): Promise<void>
    markOpened(id: string): Promise<void>
    listProjects(): Promise<Project[]>
    home(lastDocumentId: string | null): Promise<HomeData>
    setProjectCover(id: string, assetId: string | null): Promise<void>
    setProjectCoverStyle(id: string, style: string): Promise<void>
    trash(): Promise<TrashData>
    search(query: string, limit?: number): Promise<SearchResult[]>
    listBoards(projectId: string): Promise<Board[]>
    createBoard(projectId: string, title?: string): Promise<Board>
    getBoard(id: string): Promise<BoardFull>
    saveBoard(id: string, patch: { title?: string; data?: object }): Promise<void>
    deleteBoard(id: string): Promise<void>
    restoreBoard(id: string): Promise<void>
    addDraft(input: { projectId: string; documentId: string; text: string; fragment: object }): Promise<void>
    listDrafts(projectId: string): Promise<Draft[]>
    removeDraft(projectId: string, id: string): Promise<void>
    addSnippet(input: { projectId: string; documentId: string; text: string }): Promise<void>
    listSnippets(projectId: string): Promise<Snippet[]>
    removeSnippet(id: string): Promise<void>
    restoreFromTrash(id: string): Promise<void>
    listCharacters(projectId: string): Promise<Cast>
    createCharacter(projectId: string, name: string): Promise<Character>
    saveCharacter(id: string, patch: object): Promise<Character>
    moveCharacter(id: string, direction: -1 | 1): Promise<void>
    deleteCharacter(id: string): Promise<void>
    restoreCharacter(id: string): Promise<void>
    purgeCharacter(id: string): Promise<number>
    createRelationship(input: LinkInput): Promise<Relationship>
    saveRelationship(id: string, patch: Partial<LinkInput>): Promise<Relationship>
    deleteRelationship(id: string): Promise<void>
    sectionContents(projectId: string, section: Section): Promise<number>
    addSection(projectId: string, section: Section): Promise<void>
    removeSection(projectId: string, section: Section): Promise<number>
    setCharacterPeek(projectId: string, on: boolean): Promise<void>
    purgeProject(id: string): Promise<number>
    purgeDocument(id: string): Promise<number>
    purgeBoard(id: string): Promise<number>
    emptyTrash(): Promise<number>
    countExpired(days: number): Promise<number>
    purgeExpired(days: number): Promise<number>
    listRevisions(documentId: string): Promise<Revision[]>
    getRevision(documentId: string, id: string): Promise<{ id: string; title: string; content: object; createdAt: string }>
    restoreRevision(documentId: string, id: string): Promise<DocMeta>
    placeDocument(id: string, targetId: string | null): Promise<void>
    saveProjectDetails(data: ProjectDetails & { id?: string; chapter: string; groupId?: string }): Promise<string>
    createProject(title?: string): Promise<Project>
    renameProject(id: string, title: string): Promise<void>
    deleteProject(id: string): Promise<void>
    restoreProject(id: string): Promise<void>
    listDeletedProjects(): Promise<Project[]>
    listDocuments(projectId: string): Promise<DocMeta[]>
    listDeletedDocuments(projectId: string): Promise<DocMeta[]>
    getDocument(id: string): Promise<Doc>
    createDocument(input: { projectId: string; area?: Area; parentId?: string | null; kind?: 'document' | 'section'; title?: string; content?: object }): Promise<DocMeta>
    saveDocument(id: string, patch: object): Promise<DocMeta>
    duplicateDocument(id: string, title?: string): Promise<DocMeta>
    moveDocument(id: string, direction: -1 | 1): Promise<void>
    setParent(id: string, parentId: string | null): Promise<void>
    deleteDocument(id: string): Promise<string[]>
    restoreDocuments(ids: string[]): Promise<void>
    importAsset(input: { projectId: string; bytes: ArrayBuffer; name: string; width: number; height: number; reference?: boolean }): Promise<Asset>
    importPdf(input: { projectId: string; bytes: ArrayBuffer; name: string }): Promise<{ id: string; name: string; size: number }>
    listReferences(projectId: string): Promise<Asset[]>
    updateReference(id: string, patch: { caption?: string; inReference?: boolean }): Promise<void>
  }
  readUi(): Promise<Partial<Ui>>
  writeUi(ui: Ui): Promise<void>
  export(request: { id: string; format: 'pdf' | 'docx' | 'html'; bodyHtml: string; font: string; paragraphStyle: string; page: object }): Promise<string | null>
  edit(action: 'cut' | 'copy' | 'paste' | 'selectAll' | 'replace' | 'learn', value?: string): Promise<void>
  spellLanguages(): Promise<string[]>
  onContextMenu(handler: (info: ContextInfo) => void): void
  openLink(url: string): Promise<void>
  openPdf(id: string): Promise<void>
  savePicture(picture: { name: string; bytes: ArrayBuffer }): Promise<string | null>
  fullScreen(on?: boolean): Promise<void>
  onFullScreen(handler: (on: boolean) => void): void
  onFlush(handler: () => Promise<boolean>): void
}

export interface Ui {
  theme: 'light' | 'dark'; font: string; fontSize: number; lineHeight: number; measure: number
  paragraphStyle: 'spaced' | 'indented'; typewriter: boolean; sidebar: boolean; sidebarWidth: number; panel: 'details' | 'notes' | 'references' | null
  projectId: string | null; documentId: string | null
  spellcheck: boolean; trashDays: number; backupFolder: string; backupEvery: 'off' | 'daily' | 'weekly'
  pinOrder?: string[]
  shelfView?: 'grid' | 'list'
  language?: 'en' | 'ar'; shelfSort: 'edited' | 'title'; castView?: 'list' | 'cards' // language is unset until the first run picks one
  highlight: string; pages: Record<string, import('./pages').PageSetup>
}
export const DEFAULT_UI: Ui = {
  theme: 'light', font: 'Literata', fontSize: 19, lineHeight: 1.7, measure: 66, paragraphStyle: 'spaced',
  typewriter: false, spellcheck: true, shelfSort: 'edited', trashDays: 0, backupFolder: '', backupEvery: 'off', highlight: 'rgba(235, 190, 50, 0.38)', pages: {}, sidebar: true, sidebarWidth: 262, panel: null, projectId: null, documentId: null,
}
export const FONTS = ['Literata', 'EB Garamond', 'Lora', 'Amiri', 'Inter']
export const assetUrl = (id: string) => `mihbar-asset://a/${id}`

export const bridge = (window as unknown as { mihbar: Bridge }).mihbar
export const store = bridge.store
