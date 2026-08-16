import { contextBridge, ipcRenderer } from 'electron'
import type { NoveltyBridge } from '../src/types/bridge'

const bridge: NoveltyBridge = {
  openPdf: () => ipcRenderer.invoke('novelty:open-pdf'),
}

contextBridge.exposeInMainWorld('novelty', bridge)
