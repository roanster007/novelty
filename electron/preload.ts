import { contextBridge, ipcRenderer } from 'electron'
import type { NoveltyBridge } from '../src/types/bridge'

const bridge: NoveltyBridge = {
  openPdf: () => ipcRenderer.invoke('novelty:open-pdf'),
  getModelSettings: () => ipcRenderer.invoke('novelty:settings:get'),
  saveModelSettings: (input) => ipcRenderer.invoke('novelty:settings:save', input),
  clearModelSettings: () => ipcRenderer.invoke('novelty:settings:clear'),
}

contextBridge.exposeInMainWorld('novelty', bridge)
