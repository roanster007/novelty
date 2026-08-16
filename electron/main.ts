import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const IPC_OPEN_PDF = 'novelty:open-pdf'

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
    const data = await readFile(filePath)
    return {
      status: 'selected' as const,
      file: { name: path.basename(filePath), data: new Uint8Array(data) },
    }
  } catch (error) {
    return {
      status: 'error' as const,
      message: error instanceof Error ? error.message : 'The PDF could not be opened.',
    }
  }
})

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
