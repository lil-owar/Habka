const { contextBridge, ipcRenderer } = require('electron')

// A sandboxed preload cannot load local files, so the main process supplies the list.
const METHODS = ipcRenderer.sendSync('store:methods')

contextBridge.exposeInMainWorld('mihbar', {
  store: Object.fromEntries(METHODS.map((name) => [name, (...args) => ipcRenderer.invoke(`store:${name}`, ...args)])),
  invitation: () => ipcRenderer.invoke('sync:invitation'),
  readUi: () => ipcRenderer.invoke('ui:read'),
  writeUi: (ui) => ipcRenderer.invoke('ui:write', ui),
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (handler) => {
      ipcRenderer.removeAllListeners('update-status')
      ipcRenderer.on('update-status', (_e, status) => handler(status))
    },
  },
  backup: {
    pickFolder: () => ipcRenderer.invoke('backup:pickFolder'),
    now: () => ipcRenderer.invoke('backup:now'),
    status: () => ipcRenderer.invoke('backup:status'),
    run: () => ipcRenderer.invoke('backup:run'),
    choose: () => ipcRenderer.invoke('backup:choose'),
    restore: () => ipcRenderer.invoke('backup:restore'),
  },
  export: (request) => ipcRenderer.invoke('export', request),
  openLink: (url) => ipcRenderer.invoke('openLink', url),
  openPdf: (id) => ipcRenderer.invoke('openPdf', id),
  savePicture: (picture) => ipcRenderer.invoke('savePicture', picture),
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
