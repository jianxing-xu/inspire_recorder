import { app, shell, BrowserWindow, Tray, Menu, nativeImage, ipcMain, clipboard, globalShortcut } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initDb, closeDb } from './db'
import { loadSettings, getSetting, setSetting, getAllSettings } from './settings'
import {
  createRecord as dbCreateRecord,
  listRecords,
  getRecord,
  updateRecord,
  deleteRecord,
  getStats
} from './records'
import {
  startTaskWorker,
  stopTaskWorker,
  enqueueTask,
  listTasks,
  setMainWindowRef
} from './task-worker'
import { startMouseHook, stopMouseHook, getPendingText, clearPendingText } from './mouse-hook'

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let tray: Tray | null = null

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 500,
    height: 600,
    minWidth: 500,
    minHeight: 300,
    show: false,
    frame: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  setMainWindowRef(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow!.show()
  })

  mainWindow.on('close', (event) => {
    event.preventDefault()
    mainWindow!.hide()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function createTray(): void {
  const iconPath = join(__dirname, '../../resources/tray-icon.png')
  const icon = nativeImage.createFromPath(iconPath)

  if (icon.isEmpty()) {
    const emptyIcon = nativeImage.createEmpty()
    tray = new Tray(emptyIcon)
  } else {
    tray = new Tray(icon.resize({ width: 16, height: 16 }))
  }

  tray.setToolTip('Inspire Recorder')

  const contextMenu = Menu.buildFromTemplate([
    { label: '打开 Inspire Recorder', click: showMainWindow },
    { type: 'separator' },
    { label: '退出', click: () => { app.exit(0) } }
  ])

  tray.setContextMenu(contextMenu)

  tray.on('click', () => {
    if (mainWindow?.isVisible()) {
      mainWindow.focus()
    } else {
      showMainWindow()
    }
  })

  tray.on('double-click', showMainWindow)
}

function showMainWindow(): void {
  if (!mainWindow) {
    createMainWindow()
  } else if (mainWindow.isMinimized()) {
    mainWindow.restore()
  } else if (!mainWindow.isVisible()) {
    mainWindow.show()
  }
  mainWindow!.focus()
}

function initOverlayWindow(): void {
  overlayWindow = new BrowserWindow({
    width: 100,
    height: 36,
    x: -9999,
    y: -9999,
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    overlayWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/overlay`)
  } else {
    overlayWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/overlay' })
  }

  overlayWindow.on('closed', () => {
    overlayWindow = null
  })
}

export function showOverlayAt(x: number, y: number): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    initOverlayWindow()
  }

  const wasVisible = overlayWindow!.isVisible()

  overlayWindow!.setBounds({ x: Math.round(x), y: Math.round(y + 10), width: 100, height: 36 })
  overlayWindow!.showInactive()

  if (!wasVisible) {
    overlayWindow!.webContents.send('overlay:animate-in')
  }
}

export function hideOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.hide()
    overlayWindow.setBounds({ x: -9999, y: -9999, width: 100, height: 36 })
  }
}

export function closeOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close()
    overlayWindow = null
  }
}

function setupIpcHandlers(): void {
  // Records
  ipcMain.handle('record:create', (_, input) => dbCreateRecord(input))
  ipcMain.handle('record:list', (_, options) => listRecords(options))
  ipcMain.handle('record:get', (_, id) => getRecord(id))
  ipcMain.handle('record:update', (_, input) => updateRecord(input))
  ipcMain.handle('record:delete', (_, id) => deleteRecord(id))
  ipcMain.handle('record:stats', (_, period) => getStats(period))

  // Tasks
  ipcMain.handle('task:list', (_, status) => listTasks(status))

  // Settings
  ipcMain.handle('settings:get', (_, key) => getSetting(key))
  ipcMain.handle('settings:set', (_, key, value) => setSetting(key, value))
  ipcMain.handle('settings:get-all', () => getAllSettings())

  // Sync
  ipcMain.handle('sync:trigger', async () => {
    enqueueTask('sync_upload', {}, { priority: 3 })
  })

  // Overlay actions
  ipcMain.handle('overlay:record', async (_, { sourceApp }) => {
    hideOverlayWindow()
    const text = getPendingText()
    clearPendingText()
    if (!text) return null
    const record = dbCreateRecord({
      content: text,
      type: 'text',
      size_bytes: Buffer.byteLength(text, 'utf8'),
      source_app: sourceApp
    })
    enqueueTask('llm_summarize', {}, { recordId: record.id, priority: 5 })
    return record
  })

  ipcMain.handle('overlay:dismiss', () => {
    hideOverlayWindow()
  })

  // Clipboard image capture
  ipcMain.handle('clipboard:capture-image', async () => {
    const image = clipboard.readImage()
    if (!image.isEmpty()) {
      const { app: electronApp } = await import('electron')
      const path = await import('path')
      const fs = await import('fs')
      const { nanoid } = await import('nanoid')

      const imagesDir = path.join(electronApp.getPath('userData'), 'images')
      const filename = `${nanoid()}.png`
      const localPath = path.join(imagesDir, filename)
      fs.writeFileSync(localPath, image.toPNG())

      const record = dbCreateRecord({
        content: '[图片]',
        type: 'image',
        size_bytes: image.toPNG().byteLength,
        image_local_path: localPath
      })
      enqueueTask('image_upload', { recordId: record.id, localPath }, { recordId: record.id, priority: 4 })
      return record
    }
    return null
  })
}

function registerHotkeyFallback(): void {
  const hotkey = (getSetting('hotkey') as string | undefined) ?? 'CmdOrCtrl+Shift+R'
  globalShortcut.register(hotkey, () => {
    const text = clipboard.readText()
    if (text.trim()) {
      const record = dbCreateRecord({
        content: text,
        type: 'text',
        size_bytes: Buffer.byteLength(text, 'utf8'),
        source_app: 'hotkey'
      })
      enqueueTask('llm_summarize', {}, { recordId: record.id, priority: 5 })
      showMainWindow()
    }
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.inspire-recorder')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  initDb()
  loadSettings()
  setupIpcHandlers()
  createMainWindow()
  createTray()
  startTaskWorker()

  initOverlayWindow()

  try {
    const getOverlayBounds = (): { x: number; y: number; width: number; height: number } | null => {
      if (!overlayWindow || overlayWindow.isDestroyed() || !overlayWindow.isVisible()) return null
      return overlayWindow.getBounds()
    }
    startMouseHook(showOverlayAt, hideOverlayWindow, getOverlayBounds)
  } catch (err) {
    console.warn('[Main] Mouse hook unavailable, using hotkey fallback:', err)
    registerHotkeyFallback()
  }

  app.on('activate', () => {
    showMainWindow()
  })
})

app.on('window-all-closed', () => {
  // Keep app running in background
})

app.on('before-quit', () => {
  stopTaskWorker()
  stopMouseHook()
  globalShortcut.unregisterAll()
  closeDb()
})
