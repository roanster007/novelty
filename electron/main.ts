import { app, BrowserWindow, dialog, ipcMain, safeStorage } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { NoveltyDatabase } from './persistence/database'
import { ModelSettingsStore } from './persistence/model-settings-store'
import { AiTextGenerator } from './ai/text-generator'
import { ContextManager } from './context/context-manager'
import { ChatProcessor } from './chat/chat-processor'
import { ChatRequestRegistry } from './chat/chat-request-registry'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const IPC_OPEN_PDF = 'novelty:open-pdf'
let database: NoveltyDatabase | null = null
let settingsStore: ModelSettingsStore | null = null
let contextManager: ContextManager | null = null
let chatRequests: ChatRequestRegistry | null = null
let isClosingDatabase = false

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#f4f1eb',
    webPreferences: {
      preload: path.join(dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  const ownerId = window.webContents.id
  window.webContents.once('destroyed', () => chatRequests?.cancelOwner(ownerId))

  if (process.env.VITE_DEV_SERVER_URL) {
    void window.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void window.loadFile(path.join(dirname, '../dist/index.html'))
  }
}

ipcMain.handle(IPC_OPEN_PDF, async () => {
  try {
    const owner = BrowserWindow.getFocusedWindow() ?? undefined
    const result = owner
      ? await dialog.showOpenDialog(owner, {
          title: 'Open a PDF in Novelty',
          properties: ['openFile'],
          filters: [{ name: 'PDF documents', extensions: ['pdf'] }],
        })
      : await dialog.showOpenDialog({
          title: 'Open a PDF in Novelty',
          properties: ['openFile'],
          filters: [{ name: 'PDF documents', extensions: ['pdf'] }],
        })

    if (result.canceled || result.filePaths.length === 0) {
      return { status: 'cancelled' as const }
    }

    const filePath = result.filePaths[0]
    const [data, fileStats] = await Promise.all([readFile(filePath), stat(filePath, { bigint: true })])
    return {
      status: 'selected' as const,
      file: { name: path.basename(filePath), docId: fileStats.ino.toString(), data: new Uint8Array(data) },
    }
  } catch (error) {
    return {
      status: 'error' as const,
      message: error instanceof Error ? error.message : 'The PDF could not be opened.',
    }
  }
})

ipcMain.handle('novelty:settings:get', async () => settingsStore?.get() ?? null)
ipcMain.handle('novelty:settings:save', async (_event, input) => {
  if (!settingsStore) throw new Error('Settings storage is not ready.')
  chatRequests?.cancelAll()
  return settingsStore.save(input)
})
ipcMain.handle('novelty:settings:clear', async () => {
  if (!settingsStore) throw new Error('Settings storage is not ready.')
  chatRequests?.cancelAll()
  await settingsStore.clear()
})
ipcMain.handle('novelty:chat:start', async (event, input) => {
  if (!chatRequests) throw new Error('Chat processor is not ready.')
  const owner = event.sender
  const requestId = chatRequests.start(owner.id, input, (payload) => {
    if (!owner.isDestroyed()) owner.send('novelty:chat:event', payload)
  })
  return { requestId }
})
ipcMain.handle('novelty:chat:cancel', async (event, requestId) => chatRequests?.cancel(event.sender.id, requestId))
ipcMain.handle('novelty:contexts:list', async (_event, docId) => contextManager?.list(docId) ?? [])
ipcMain.handle('novelty:contexts:create', async (_event, input) => {
  if (!contextManager) throw new Error('Context storage is not ready.')
  return contextManager.createContext(input)
})
ipcMain.handle('novelty:contexts:merge', async (_event, input) => {
  if (!contextManager) throw new Error('Context storage is not ready.')
  return contextManager.mergeContext(input)
})

app.whenReady().then(() => {
  database = new NoveltyDatabase(path.join(app.getPath('userData'), 'novelty.leveldb'))
  settingsStore = new ModelSettingsStore(database, safeStorage)
  contextManager = new ContextManager(database, new AiTextGenerator(settingsStore))
  chatRequests = new ChatRequestRegistry(new ChatProcessor(settingsStore, contextManager))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', (event) => {
  if (!database || isClosingDatabase) return
  event.preventDefault()
  isClosingDatabase = true
  void database.close().finally(() => app.quit())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
