const { contextBridge, ipcRenderer } = require('electron')

const METHODS = [
  'listProjects', 'home', 'setProjectCover', 'trash', 'restoreFromTrash', 'placeDocument', 'search', 'listBoards', 'createBoard', 'getBoard', 'saveBoard', 'deleteBoard', 'restoreBoard', 'addSnippet', 'listSnippets', 'removeSnippet', 'createProject', 'renameProject', 'deleteProject', 'restoreProject', 'listDeletedProjects',
  'listDocuments', 'listDeletedDocuments', 'getDocument', 'createDocument', 'saveDocument', 'duplicateDocument',
  'moveDocument', 'setParent', 'deleteDocument', 'restoreDocuments', 'importAsset', 'listReferences', 'updateReference',
]

contextBridge.exposeInMainWorld('mihbar', {
  store: Object.fromEntries(METHODS.map((name) => [name, (...args) => ipcRenderer.invoke(`store:${name}`, ...args)])),
  readUi: () => ipcRenderer.invoke('ui:read'),
  writeUi: (ui) => ipcRenderer.invoke('ui:write', ui),
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (handler) => {
      ipcRenderer.removeAllListeners('update-status')
      ipcRenderer.on('update-status', (_e, status) => handler(status))
    },
  },
  export: (request) => ipcRenderer.invoke('export', request),
  fullScreen: (on) => ipcRenderer.invoke('fullScreen', on),
  onFullScreen: (handler) => {
    ipcRenderer.removeAllListeners('fullscreen-changed')
    ipcRenderer.on('fullscreen-changed', (_e, on) => handler(on))
  },
  edit: (action, value) => ipcRenderer.invoke('edit', action, value),
  spellLanguages: () => ipcRenderer.invoke('spellLanguages'),
  onContextMenu: (handler) => {
    ipcRenderer.removeAllListeners('context-menu')
    ipcRenderer.on('context-menu', (_e, info) => handler(info))
  },
  onFlush: (handler) => {
    ipcRenderer.removeAllListeners('flush')
    ipcRenderer.on('flush', async () => ipcRenderer.send('flushed', await handler()))
  },
})
