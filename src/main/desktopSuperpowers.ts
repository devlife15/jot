import {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  nativeImage,
  Notification,
  screen,
  Tray
} from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import type { FocusSessionState, QuickCapturePayload } from '@shared/types'
import { parseQuickTaskInput } from '@shared/taskParser'
import { createTask, getAllSettings, getOrCreateDailyNote, listTasks, upsertNote } from './db'
import { pushTaskChangeToGCal, syncNow } from './gcalSync'
import { mirrorNote, mirrorTask } from './mdMirror'
import iconPath from '../../resources/icon.png?asset'

const PRE_BLOCK_POLL_MS = 30_000
const PRE_BLOCK_MIN_MS = 4 * 60_000
const PRE_BLOCK_MAX_MS = 6 * 60_000

let tray: Tray | null = null
let quickCaptureWin: BrowserWindow | null = null
let focusInterval: ReturnType<typeof setInterval> | null = null
let notifierInterval: ReturnType<typeof setInterval> | null = null
let openMainWindowRef: (() => BrowserWindow) | null = null

const notifiedBlocks = new Set<string>()

let focusState: FocusSessionState = {
  active: false,
  paused: false,
  taskId: null,
  title: '',
  totalSeconds: 0,
  remainingSeconds: 0
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatTime12h(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
}

function formatTodayKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function showMainWindow(): void {
  if (openMainWindowRef) {
    openMainWindowRef()
    return
  }
  const win = BrowserWindow.getAllWindows().find((w) => w !== quickCaptureWin)
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  win.moveTop()
}

function broadcastEvent(channel: string, payload?: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      if (payload !== undefined) {
        win.webContents.send(channel, payload)
      } else {
        win.webContents.send(channel)
      }
    }
  }
}

// ============================================================================
// Focus Mode Countdown Engine
// ============================================================================

export function getFocusState(): FocusSessionState {
  return { ...focusState }
}

function broadcastFocus(): void {
  broadcastEvent('focus:state', getFocusState())
  updateTrayPresentation()
}

function clearFocusTimer(): void {
  if (focusInterval) {
    clearInterval(focusInterval)
    focusInterval = null
  }
}

export function startFocusSession(input: {
  taskId?: string | null
  title: string
  durationMin: number
}): FocusSessionState {
  clearFocusTimer()
  const totalSeconds = Math.max(60, Math.round(input.durationMin * 60))
  focusState = {
    active: true,
    paused: false,
    taskId: input.taskId ?? null,
    title: input.title.trim() || 'Deep Focus',
    totalSeconds,
    remainingSeconds: totalSeconds
  }

  focusInterval = setInterval(() => {
    if (!focusState.active || focusState.paused) return
    focusState = {
      ...focusState,
      remainingSeconds: Math.max(0, focusState.remainingSeconds - 1)
    }

    if (focusState.remainingSeconds === 0) {
      const finishedTitle = focusState.title
      clearFocusTimer()
      focusState = {
        active: false,
        paused: false,
        taskId: null,
        title: '',
        totalSeconds: 0,
        remainingSeconds: 0
      }
      if (Notification.isSupported()) {
        const notif = new Notification({
          title: 'Focus session complete',
          body: `Finished "${finishedTitle}". Great work!`
        })
        notif.on('click', showMainWindow)
        notif.show()
      }
    }

    broadcastFocus()
  }, 1000)

  broadcastFocus()
  return getFocusState()
}

export function toggleFocusPause(): FocusSessionState {
  if (!focusState.active) return getFocusState()
  focusState = {
    ...focusState,
    paused: !focusState.paused
  }
  broadcastFocus()
  return getFocusState()
}

export function addFocusMinutes(minutes: number): FocusSessionState {
  if (!focusState.active) return getFocusState()
  const delta = Math.round(minutes * 60)
  focusState = {
    ...focusState,
    totalSeconds: Math.max(60, focusState.totalSeconds + delta),
    remainingSeconds: Math.max(15, focusState.remainingSeconds + delta)
  }
  broadcastFocus()
  return getFocusState()
}

export function stopFocusSession(): FocusSessionState {
  clearFocusTimer()
  focusState = {
    active: false,
    paused: false,
    taskId: null,
    title: '',
    totalSeconds: 0,
    remainingSeconds: 0
  }
  broadcastFocus()
  return getFocusState()
}

// ============================================================================
// OS System Tray Integration
// ============================================================================

function updateTrayPresentation(): void {
  if (!tray || tray.isDestroyed()) return

  const countdown = formatCountdown(focusState.remainingSeconds)
  const tooltip = focusState.active
    ? `Jot: ${focusState.paused ? 'Paused' : 'Focus'} (${focusState.title}, ${countdown})`
    : 'Jot: Local-First Time Blocking & Notes'

  tray.setToolTip(tooltip)

  if (process.platform === 'darwin') {
    tray.setTitle(focusState.active ? ` ${countdown}` : '')
  }

  const menuItems: Electron.MenuItemConstructorOptions[] = []

  if (focusState.active) {
    menuItems.push(
      {
        label: `${focusState.paused ? 'Paused' : 'Focusing'}: ${focusState.title} (${countdown})`,
        enabled: false
      },
      {
        label: focusState.paused ? 'Resume Focus' : 'Pause Focus',
        click: () => toggleFocusPause()
      },
      {
        label: 'Stop Focus',
        click: () => stopFocusSession()
      },
      { type: 'separator' }
    )
  }

  menuItems.push(
    { label: 'Open Jot', click: showMainWindow },
    { label: 'Quick Capture (Alt+Space)', click: () => toggleQuickCaptureWindow() },
    { label: 'Sync Google Calendar', click: () => void syncNow() },
    { type: 'separator' },
    { label: 'Quit Jot', click: () => app.quit() }
  )

  tray.setContextMenu(Menu.buildFromTemplate(menuItems))
}

export function initSystemTray(): void {
  if (tray) return
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    tray = new Tray(img)
    tray.on('click', showMainWindow)
    tray.on('double-click', showMainWindow)
    updateTrayPresentation()
  } catch (err) {
    console.error('[tray] Failed to initialize system tray:', err)
  }
}

export function destroySystemTray(): void {
  clearFocusTimer()
  if (tray && !tray.isDestroyed()) {
    tray.destroy()
  }
  tray = null
}

// ============================================================================
// 5-Minute Pre-Block Native Notifications
// ============================================================================

function checkUpcomingBlocks(): void {
  const settings = getAllSettings()
  if (!settings.notifications_enabled || !Notification.isSupported()) return

  const nowMs = Date.now()
  const allTasks = listTasks()

  for (const task of allTasks) {
    if (task.status === 'done' || !task.scheduled_start) continue
    const startMs = new Date(task.scheduled_start).getTime()
    if (Number.isNaN(startMs)) continue

    const msUntil = startMs - nowMs
    if (msUntil >= PRE_BLOCK_MIN_MS && msUntil <= PRE_BLOCK_MAX_MS) {
      const key = `${task.id}:${task.scheduled_start}`
      if (notifiedBlocks.has(key)) continue
      notifiedBlocks.add(key)

      const notif = new Notification({
        title: 'Starting in 5 minutes',
        body: `${task.title} · ${formatTime12h(task.scheduled_start)}${task.duration_min ? ` (${task.duration_min}m)` : ''}`
      })
      notif.on('click', showMainWindow)
      notif.show()
    }
  }
}

export function startBlockNotifier(): void {
  stopBlockNotifier()
  checkUpcomingBlocks()
  notifierInterval = setInterval(checkUpcomingBlocks, PRE_BLOCK_POLL_MS)
}

export function stopBlockNotifier(): void {
  if (notifierInterval) {
    clearInterval(notifierInterval)
    notifierInterval = null
  }
}

// ============================================================================
// Global Quick-Capture Floating Window (Alt+Space / Ctrl+Shift+A)
// ============================================================================

function createQuickCaptureWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 616,
    height: 156,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('blur', () => {
    if (win.isVisible()) {
      win.hide()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#quick-capture`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'quick-capture' })
  }

  return win
}

export function toggleQuickCaptureWindow(): void {
  if (!quickCaptureWin || quickCaptureWin.isDestroyed()) {
    quickCaptureWin = createQuickCaptureWindow()
  }

  if (quickCaptureWin.isVisible()) {
    quickCaptureWin.hide()
    return
  }

  const cursorPoint = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursorPoint)
  const { x, y, width, height } = display.workArea
  const winWidth = 616
  const posX = Math.round(x + (width - winWidth) / 2)
  const posY = Math.round(y + Math.max(72, height * 0.2))

  quickCaptureWin.setPosition(posX, posY, false)
  quickCaptureWin.setAlwaysOnTop(true, 'floating')
  quickCaptureWin.show()
  quickCaptureWin.focus()
  quickCaptureWin.webContents.send('quickCapture:opened')
}

export function hideQuickCaptureWindow(): void {
  if (quickCaptureWin && !quickCaptureWin.isDestroyed()) {
    quickCaptureWin.hide()
  }
}

export function handleQuickCaptureSubmit(payload: QuickCapturePayload): { ok: boolean } {
  const text = payload.text.trim()
  if (!text) {
    hideQuickCaptureWindow()
    return { ok: false }
  }

  const todayKey = formatTodayKey()

  if (payload.mode === 'note') {
    const daily = getOrCreateDailyNote(todayKey)
    const existing = daily.content_md.trimEnd()
    const nextContent = existing ? `${existing}\n- ${text}` : `- ${text}`
    const updated = upsertNote({
      id: daily.id,
      kind: 'daily',
      title: daily.title,
      daily_date: todayKey,
      content_md: nextContent,
      tags: daily.tags
    })
    mirrorNote(updated)
    broadcastEvent('notes:changed')
  } else {
    const parsed = parseQuickTaskInput(text)
    const created = createTask({
      title: parsed.title,
      duration_min: parsed.duration_min,
      tag: parsed.tag,
      category: parsed.category,
      due_date: payload.destination === 'inbox' ? null : todayKey
    })
    mirrorTask(created)
    void pushTaskChangeToGCal(null, created)
    broadcastEvent('tasks:changed')
  }

  hideQuickCaptureWindow()
  return { ok: true }
}

export function initDesktopSuperpowers(openMainWindow: () => BrowserWindow): void {
  openMainWindowRef = openMainWindow
  initSystemTray()
  startBlockNotifier()

  // Pre-warm quick capture window silently
  quickCaptureWin = createQuickCaptureWindow()

  // Register Alt+Space and Ctrl/Cmd+Shift+A for reliable global quick capture
  try {
    globalShortcut.register('Alt+Space', () => {
      toggleQuickCaptureWindow()
    })
  } catch {
    // Alt+Space may already be reserved on some systems
  }
  try {
    globalShortcut.register('CommandOrControl+Shift+A', () => {
      toggleQuickCaptureWindow()
    })
  } catch {
    // Ignore if unavailable
  }
}

export function shutdownDesktopSuperpowers(): void {
  globalShortcut.unregisterAll()
  stopBlockNotifier()
  destroySystemTray()
  if (quickCaptureWin && !quickCaptureWin.isDestroyed()) {
    quickCaptureWin.destroy()
  }
  quickCaptureWin = null
}
