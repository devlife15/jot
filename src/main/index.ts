import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { closeDatabase, initDatabase } from './db'
import { initDesktopSuperpowers, shutdownDesktopSuperpowers } from './desktopSuperpowers'
import { startGCalPoller, stopGCalPoller, triggerFocusSync } from './gcalSync'
import { registerIpcHandlers, runRoutineMaterialization } from './ipc'

let mainWindowRef: BrowserWindow | null = null
let isQuitting = false
let lastRoutineDateKey = ''
let routineRolloverTimer: ReturnType<typeof setInterval> | null = null

function getLocalTodayKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function checkRoutineDateRollover(): void {
  const todayKey = getLocalTodayKey()
  if (todayKey !== lastRoutineDateKey) {
    lastRoutineDateKey = todayKey
    runRoutineMaterialization(true)
  }
}

function showOrCreateMainWindow(): BrowserWindow {
  if (!mainWindowRef || mainWindowRef.isDestroyed()) {
    return createWindow()
  }
  if (mainWindowRef.isMinimized()) mainWindowRef.restore()
  mainWindowRef.show()
  mainWindowRef.focus()
  mainWindowRef.moveTop()
  return mainWindowRef
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showOrCreateMainWindow()
  })
}

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'Jot',
    backgroundColor: '#080808',
    show: false,
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('focus', () => {
    checkRoutineDateRollover()
    triggerFocusSync()
  })

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on('closed', () => {
    if (mainWindowRef === mainWindow) {
      mainWindowRef = null
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindowRef = mainWindow
  return mainWindow
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return
  electronApp.setAppUserModelId('com.jot.desktop')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  initDatabase()
  lastRoutineDateKey = getLocalTodayKey()
  runRoutineMaterialization(false)
  routineRolloverTimer = setInterval(checkRoutineDateRollover, 60_000)
  registerIpcHandlers()
  createWindow()
  startGCalPoller()
  initDesktopSuperpowers(showOrCreateMainWindow)

  app.on('activate', function () {
    showOrCreateMainWindow()
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  if (routineRolloverTimer) {
    clearInterval(routineRolloverTimer)
    routineRolloverTimer = null
  }
  shutdownDesktopSuperpowers()
  stopGCalPoller()
  closeDatabase()
})
