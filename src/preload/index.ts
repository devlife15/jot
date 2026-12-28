import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  CreateHabitInput,
  CreateProjectInput,
  CreateRoutineInput,
  CreateTaskInput,
  FocusSessionState,
  GCalSyncStatus,
  JotAPI,
  QuickCapturePayload,
  UpdateHabitInput,
  UpdateProjectInput,
  UpdateRoutineInput,
  UpdateTaskInput,
  UpsertNoteInput
} from '@shared/types'

const api: JotAPI = {
  tasks: {
    list: () => ipcRenderer.invoke('tasks:list'),
    create: (input: CreateTaskInput) => ipcRenderer.invoke('tasks:create', input),
    update: (input: UpdateTaskInput) => ipcRenderer.invoke('tasks:update', input),
    delete: (id: string) => ipcRenderer.invoke('tasks:delete', id),
    rollover: (todayDate: string) => ipcRenderer.invoke('tasks:rollover', todayDate)
  },
  routines: {
    list: () => ipcRenderer.invoke('routines:list'),
    create: (input: CreateRoutineInput) => ipcRenderer.invoke('routines:create', input),
    update: (input: UpdateRoutineInput) => ipcRenderer.invoke('routines:update', input),
    delete: (id: string) => ipcRenderer.invoke('routines:delete', id),
    materialize: () => ipcRenderer.invoke('routines:materialize')
  },
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    create: (input: CreateProjectInput) => ipcRenderer.invoke('projects:create', input),
    update: (input: UpdateProjectInput) => ipcRenderer.invoke('projects:update', input),
    delete: (id: string) => ipcRenderer.invoke('projects:delete', id)
  },
  habits: {
    list: () => ipcRenderer.invoke('habits:list'),
    create: (input: CreateHabitInput) => ipcRenderer.invoke('habits:create', input),
    update: (input: UpdateHabitInput) => ipcRenderer.invoke('habits:update', input),
    delete: (id: string) => ipcRenderer.invoke('habits:delete', id),
    listLogs: () => ipcRenderer.invoke('habits:listLogs'),
    setLog: (habitId: string, logDate: string, value: number) =>
      ipcRenderer.invoke('habits:setLog', habitId, logDate, value)
  },
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    getDaily: (date: string) => ipcRenderer.invoke('notes:getDaily', date),
    getByTask: (taskId: string) => ipcRenderer.invoke('notes:getByTask', taskId),
    upsert: (input: UpsertNoteInput) => ipcRenderer.invoke('notes:upsert', input),
    delete: (id: string) => ipcRenderer.invoke('notes:delete', id),
    onNotesChanged: (callback: () => void) => {
      const listener = (): void => {
        callback()
      }
      ipcRenderer.on('notes:changed', listener)
      return () => {
        ipcRenderer.removeListener('notes:changed', listener)
      }
    }
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    getKey: (key: string) => ipcRenderer.invoke('settings:getKey', key),
    set: (key: string, value: string) => ipcRenderer.invoke('settings:set', key, value)
  },
  gcal: {
    getStatus: () => ipcRenderer.invoke('gcal:getStatus'),
    importKey: () => ipcRenderer.invoke('gcal:importKey'),
    removeKey: () => ipcRenderer.invoke('gcal:removeKey'),
    testConnection: (calendarId?: string) => ipcRenderer.invoke('gcal:testConnection', calendarId),
    syncNow: () => ipcRenderer.invoke('gcal:syncNow'),
    fullResync: () => ipcRenderer.invoke('gcal:fullResync'),
    onStatusChanged: (callback: (status: GCalSyncStatus) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: GCalSyncStatus): void => {
        callback(status)
      }
      ipcRenderer.on('gcal:status', listener)
      return () => {
        ipcRenderer.removeListener('gcal:status', listener)
      }
    },
    onTasksChanged: (callback: () => void) => {
      const listener = (): void => {
        callback()
      }
      ipcRenderer.on('tasks:changed', listener)
      return () => {
        ipcRenderer.removeListener('tasks:changed', listener)
      }
    }
  },
  focus: {
    getState: () => ipcRenderer.invoke('focus:getState'),
    start: (input) => ipcRenderer.invoke('focus:start', input),
    togglePause: () => ipcRenderer.invoke('focus:togglePause'),
    addMinutes: (minutes: number) => ipcRenderer.invoke('focus:addMinutes', minutes),
    stop: () => ipcRenderer.invoke('focus:stop'),
    onStateChanged: (callback: (state: FocusSessionState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: FocusSessionState): void => {
        callback(state)
      }
      ipcRenderer.on('focus:state', listener)
      return () => {
        ipcRenderer.removeListener('focus:state', listener)
      }
    }
  },
  quickCapture: {
    submit: (payload: QuickCapturePayload) => ipcRenderer.invoke('quickCapture:submit', payload),
    hide: () => ipcRenderer.invoke('quickCapture:hide')
  },
  mirror: {
    selectDir: () => ipcRenderer.invoke('mirror:selectDir'),
    clearDir: () => ipcRenderer.invoke('mirror:clearDir'),
    syncAll: () => ipcRenderer.invoke('mirror:syncAll'),
    openDir: () => ipcRenderer.invoke('mirror:openDir')
  },
  backup: {
    exportSqlite: () => ipcRenderer.invoke('backup:exportSqlite'),
    exportJson: () => ipcRenderer.invoke('backup:exportJson')
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
