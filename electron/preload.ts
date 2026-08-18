import { contextBridge, ipcRenderer } from 'electron'
import type { NoveltyBridge } from '../src/types/bridge'

const bridge: NoveltyBridge = {
  openPdf: () => ipcRenderer.invoke('novelty:open-pdf'),
  getModelSettings: () => ipcRenderer.invoke('novelty:settings:get'),
  saveModelSettings: (input) => ipcRenderer.invoke('novelty:settings:save', input),
  clearModelSettings: () => ipcRenderer.invoke('novelty:settings:clear'),
  listContexts: (docId) => ipcRenderer.invoke('novelty:contexts:list', docId),
  createContext: (input) => ipcRenderer.invoke('novelty:contexts:create', input),
  mergeContext: (input) => ipcRenderer.invoke('novelty:contexts:merge', input),
  startChat: (input) => ipcRenderer.invoke('novelty:chat:start', input),
  cancelChat: (requestId) => ipcRenderer.invoke('novelty:chat:cancel', requestId),
  onChatEvent: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof listener>[0]) => listener(payload)
    ipcRenderer.on('novelty:chat:event', handler)
    return () => ipcRenderer.removeListener('novelty:chat:event', handler)
  },
}

contextBridge.exposeInMainWorld('novelty', bridge)
