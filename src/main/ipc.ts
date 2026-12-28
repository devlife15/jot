import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { writeFileSync } from 'fs'
import type {
  CreateHabitInput,
  CreateProjectInput,
  CreateRoutineInput,
  CreateTaskInput,
  QuickCapturePayload,
  UpdateHabitInput,
  UpdateProjectInput,
  UpdateRoutineInput,
  UpdateTaskInput,
  UpsertNoteInput
} from '@shared/types'
import {
  backupDatabaseToFile,
  createHabit,
  createProject,
  createRoutine,
  createTask,
  deleteHabit,
  deleteNote,
  deleteProject,
  deleteRoutine,
  deleteTask,
  getAllSettings,
  getNoteById,
  getOrCreateDailyNote,
  getOrCreateTaskNote,
  getSettingKey,
  getTaskById,
  listHabitLogs,
  listHabits,
  listNotes,
  listProjects,
  listRoutines,
  listTasks,
  materializeRoutines,
  type MaterializeResult,
  rolloverTasks,
  setHabitLog,
  setSetting,
  updateHabit,
  updateProject,
  updateRoutine,
  updateTask,
  upsertNote
} from './db'
import {
  fullResyncNow,
  getGCalSyncStatus,
  handleGCalSettingChange,
  importServiceAccountKey,
  pushTaskChangeToGCal,
  pushTaskDeleteToGCal,
  removeServiceAccountKey,
  syncNow,
  testGCalConnection
} from './gcalSync'
import {
  mirrorNote,
  mirrorTask,
  removeMirroredNote,
  removeMirroredTask,
  syncAllToMirrorDir
} from './mdMirror'
import {
  addFocusMinutes,
  getFocusState,
  handleQuickCaptureSubmit,
  hideQuickCaptureWindow,
  startFocusSession,
  stopFocusSession,
  toggleFocusPause
} from './desktopSuperpowers'

function todayDateStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function syncMaterializedChanges(changes: MaterializeResult): void {
  for (const created of changes.created) {
    mirrorTask(created)
    if (created.scheduled_start && created.scheduled_end) {
      void pushTaskChangeToGCal(null, created)
    }
  }
  for (const updated of changes.updated) {
    mirrorTask(updated)
    if (updated.scheduled_start || updated.google_event_id) {
      void pushTaskChangeToGCal(updated, updated)
    }
  }
  for (const removed of changes.deleted) {
    removeMirroredTask(removed.id)
    if (removed.google_event_id) {
      void pushTaskDeleteToGCal(removed)
    }
  }
}

export function runRoutineMaterialization(broadcastIfChanged = false): void {
  const changes = materializeRoutines()
  syncMaterializedChanges(changes)
  if (
    broadcastIfChanged &&
    (changes.created.length > 0 || changes.deleted.length > 0 || changes.updated.length > 0)
  ) {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('tasks:changed')
      }
    }
  }
}

export function registerIpcHandlers(): void {
  // Tasks (with instant outbound Google Calendar sync + .md mirror hooks)
  ipcMain.handle('tasks:list', () => listTasks())

  ipcMain.handle('tasks:create', (_event, input: CreateTaskInput) => {
    const created = createTask(input)
    mirrorTask(created)
    void pushTaskChangeToGCal(null, created)
    return created
  })

  ipcMain.handle('tasks:update', (_event, input: UpdateTaskInput) => {
    const prev = getTaskById(input.id)
    const updated = updateTask(input)
    mirrorTask(updated)
    void pushTaskChangeToGCal(prev, updated)
    return updated
  })

  ipcMain.handle('tasks:delete', (_event, id: string) => {
    const prev = getTaskById(id)
    const ok = deleteTask(id)
    if (ok) {
      removeMirroredTask(id)
      if (prev) {
        void pushTaskDeleteToGCal(prev)
      }
    }
    return ok
  })

  ipcMain.handle('tasks:rollover', (_event, todayDate: string) => rolloverTasks(todayDate))

  // Routines (Recurring Tasks)
  ipcMain.handle('routines:list', () => listRoutines())

  ipcMain.handle('routines:create', (_event, input: CreateRoutineInput) => {
    const { routine, changes } = createRoutine(input)
    syncMaterializedChanges(changes)
    return { routine, tasks: listTasks() }
  })

  ipcMain.handle('routines:update', (_event, input: UpdateRoutineInput) => {
    const { routine, changes } = updateRoutine(input)
    syncMaterializedChanges(changes)
    return { routine, tasks: listTasks() }
  })

  ipcMain.handle('routines:delete', (_event, id: string) => {
    const { ok, deletedTasks } = deleteRoutine(id)
    syncMaterializedChanges({ created: [], updated: [], deleted: deletedTasks })
    return { ok, tasks: listTasks() }
  })

  ipcMain.handle('routines:materialize', () => {
    runRoutineMaterialization(false)
    return listTasks()
  })

  // Projects
  ipcMain.handle('projects:list', () => listProjects())
  ipcMain.handle('projects:create', (_event, input: CreateProjectInput) => createProject(input))
  ipcMain.handle('projects:update', (_event, input: UpdateProjectInput) => updateProject(input))
  ipcMain.handle('projects:delete', (_event, id: string) => deleteProject(id))

  // Habits & Logs
  ipcMain.handle('habits:list', () => listHabits())
  ipcMain.handle('habits:create', (_event, input: CreateHabitInput) => createHabit(input))
  ipcMain.handle('habits:update', (_event, input: UpdateHabitInput) => updateHabit(input))
  ipcMain.handle('habits:delete', (_event, id: string) => deleteHabit(id))
  ipcMain.handle('habits:listLogs', () => listHabitLogs())
  ipcMain.handle('habits:setLog', (_event, habitId: string, logDate: string, value: number) =>
    setHabitLog(habitId, logDate, value)
  )

  // Notes (with .md mirror hooks)
  ipcMain.handle('notes:list', () => listNotes())
  ipcMain.handle('notes:getDaily', (_event, date: string) => getOrCreateDailyNote(date))
  ipcMain.handle('notes:getByTask', (_event, taskId: string) => getOrCreateTaskNote(taskId))

  ipcMain.handle('notes:upsert', (_event, input: UpsertNoteInput) => {
    const saved = upsertNote(input)
    mirrorNote(saved)
    return saved
  })

  ipcMain.handle('notes:delete', (_event, id: string) => {
    const prev = getNoteById(id)
    const ok = deleteNote(id)
    if (ok && prev) {
      removeMirroredNote(prev)
    }
    return ok
  })

  // Settings
  ipcMain.handle('settings:getAll', () => getAllSettings())
  ipcMain.handle('settings:getKey', (_event, key: string) => getSettingKey(key))
  ipcMain.handle('settings:set', (_event, key: string, value: string) => {
    const updated = setSetting(key, value)
    handleGCalSettingChange(key)
    return updated
  })

  // Google Calendar Sync
  ipcMain.handle('gcal:getStatus', () => getGCalSyncStatus())

  ipcMain.handle('gcal:importKey', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select Google Service Account JSON Key',
      filters: [{ name: 'JSON Key Files', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, cancelled: true }
    }
    return importServiceAccountKey(result.filePaths[0])
  })

  ipcMain.handle('gcal:removeKey', () => removeServiceAccountKey())

  ipcMain.handle('gcal:testConnection', (_event, calendarId?: string) =>
    testGCalConnection(calendarId)
  )

  ipcMain.handle('gcal:syncNow', () => syncNow())
  ipcMain.handle('gcal:fullResync', () => fullResyncNow())

  // Focus Mode Timer
  ipcMain.handle('focus:getState', () => getFocusState())
  ipcMain.handle(
    'focus:start',
    (_event, input: { taskId?: string | null; title: string; durationMin: number }) =>
      startFocusSession(input)
  )
  ipcMain.handle('focus:togglePause', () => toggleFocusPause())
  ipcMain.handle('focus:addMinutes', (_event, minutes: number) => addFocusMinutes(minutes))
  ipcMain.handle('focus:stop', () => stopFocusSession())

  // Global Quick Capture
  ipcMain.handle('quickCapture:submit', (_event, payload: QuickCapturePayload) =>
    handleQuickCaptureSubmit(payload)
  )
  ipcMain.handle('quickCapture:hide', () => hideQuickCaptureWindow())

  // Plain Markdown Folder Mirroring
  ipcMain.handle('mirror:selectDir', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select Folder for Plain Markdown Mirroring',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, cancelled: true }
    }
    const dir = result.filePaths[0]
    setSetting('md_mirror_dir', dir)
    const synced = syncAllToMirrorDir()
    return {
      ok: synced.ok,
      dir,
      count: synced.count,
      error: synced.error
    }
  })

  ipcMain.handle('mirror:clearDir', () => {
    setSetting('md_mirror_dir', '')
  })

  ipcMain.handle('mirror:syncAll', () => syncAllToMirrorDir())

  ipcMain.handle('mirror:openDir', async () => {
    const dir = getAllSettings().md_mirror_dir.trim()
    if (dir) {
      await shell.openPath(dir)
    }
  })

  // One-Click Backup Exports (WAL-safe SQLite .db & Portable JSON)
  ipcMain.handle('backup:exportSqlite', async () => {
    const result = await dialog.showSaveDialog({
      title: 'Export Jot SQLite Database Backup',
      defaultPath: `jot-backup-${todayDateStamp()}.db`,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    })
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true }
    }
    try {
      await backupDatabaseToFile(result.filePath)
      return { ok: true, path: result.filePath }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to export SQLite backup'
      }
    }
  })

  ipcMain.handle('backup:exportJson', async () => {
    const result = await dialog.showSaveDialog({
      title: 'Export Jot JSON Snapshot',
      defaultPath: `jot-backup-${todayDateStamp()}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true }
    }
    try {
      const settings = getAllSettings()
      const payload = {
        exported_at: new Date().toISOString(),
        app: 'Jot',
        version: '1.0.0',
        settings: {
          theme: settings.theme,
          color_palette: settings.color_palette,
          calendar_view: settings.calendar_view,
          notifications_enabled: settings.notifications_enabled,
          daily_quote_enabled: settings.daily_quote_enabled,
          custom_quotes: settings.custom_quotes
        },
        tasks: listTasks(),
        projects: listProjects(),
        routines: listRoutines(),
        habits: listHabits(),
        habit_logs: listHabitLogs(),
        notes: listNotes()
      }
      writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf-8')
      return { ok: true, path: result.filePath }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to export JSON backup'
      }
    }
  })
}
