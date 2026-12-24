import { dialog, ipcMain } from 'electron'
import type { CreateTaskInput, UpdateTaskInput, UpsertNoteInput } from '@shared/types'
import {
  createTask,
  deleteNote,
  deleteTask,
  getAllSettings,
  getOrCreateDailyNote,
  getOrCreateTaskNote,
  getTaskById,
  listNotes,
  listTasks,
  rolloverTasks,
  setSetting,
  updateTask,
  upsertNote
} from './db'
import {
  getGCalSyncStatus,
  handleGCalSettingChange,
  importServiceAccountKey,
  pushTaskChangeToGCal,
  pushTaskDeleteToGCal,
  removeServiceAccountKey,
  syncNow,
  testGCalConnection
} from './gcalSync'

export function registerIpcHandlers(): void {
  // Tasks (with instant outbound Google Calendar sync hooks)
  ipcMain.handle('tasks:list', () => listTasks())

  ipcMain.handle('tasks:create', (_event, input: CreateTaskInput) => {
    const created = createTask(input)
    void pushTaskChangeToGCal(null, created)
    return created
  })

  ipcMain.handle('tasks:update', (_event, input: UpdateTaskInput) => {
    const prev = getTaskById(input.id)
    const updated = updateTask(input)
    void pushTaskChangeToGCal(prev, updated)
    return updated
  })

  ipcMain.handle('tasks:delete', (_event, id: string) => {
    const prev = getTaskById(id)
    const ok = deleteTask(id)
    if (ok && prev) {
      void pushTaskDeleteToGCal(prev)
    }
    return ok
  })

  ipcMain.handle('tasks:rollover', (_event, todayDate: string) => rolloverTasks(todayDate))

  // Notes
  ipcMain.handle('notes:list', () => listNotes())
  ipcMain.handle('notes:getDaily', (_event, date: string) => getOrCreateDailyNote(date))
  ipcMain.handle('notes:getByTask', (_event, taskId: string) => getOrCreateTaskNote(taskId))
  ipcMain.handle('notes:upsert', (_event, input: UpsertNoteInput) => upsertNote(input))
  ipcMain.handle('notes:delete', (_event, id: string) => deleteNote(id))

  // Settings
  ipcMain.handle('settings:getAll', () => getAllSettings())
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
}
