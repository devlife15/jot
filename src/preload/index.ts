import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  CreateTaskInput,
  GCalSyncStatus,
  JotAPI,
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
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    getDaily: (date: string) => ipcRenderer.invoke('notes:getDaily', date),
    getByTask: (taskId: string) => ipcRenderer.invoke('notes:getByTask', taskId),
    upsert: (input: UpsertNoteInput) => ipcRenderer.invoke('notes:upsert', input),
    delete: (id: string) => ipcRenderer.invoke('notes:delete', id)
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    set: (key: string, value: string) => ipcRenderer.invoke('settings:set', key, value)
  },
  gcal: {
    getStatus: () => ipcRenderer.invoke('gcal:getStatus'),
    importKey: () => ipcRenderer.invoke('gcal:importKey'),
    removeKey: () => ipcRenderer.invoke('gcal:removeKey'),
    testConnection: (calendarId?: string) => ipcRenderer.invoke('gcal:testConnection', calendarId),
    syncNow: () => ipcRenderer.invoke('gcal:syncNow'),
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
