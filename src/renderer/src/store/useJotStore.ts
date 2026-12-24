import { create } from 'zustand'
import type {
  AppSettings,
  CalendarViewMode,
  ColorPalette,
  CreateTaskInput,
  GCalSyncStatus,
  NavSection,
  Note,
  Task,
  ThemeMode,
  UpdateTaskInput,
  UpsertNoteInput
} from '@shared/types'
import { addDaysToKey, getTodayKey } from '@renderer/utils/dateUtils'

export interface DraggingTaskState {
  task: Task
  pointerX: number
  pointerY: number
}

interface JotStoreState {
  isLoaded: boolean
  tasks: Task[]
  notes: Note[]
  settings: AppSettings
  gcalStatus: GCalSyncStatus

  activeNav: NavSection
  anchorDate: string
  sidebarOpen: boolean
  scratchpadOpen: boolean
  selectedTaskId: string | null
  selectedNoteId: string | null
  commandPaletteOpen: boolean
  settingsOpen: boolean
  quickAddFocusTick: number
  toastMessage: string | null

  // Sidebar -> Calendar custom pointer drag state
  draggingTask: DraggingTaskState | null

  // Actions
  hydrate: () => Promise<void>
  setActiveNav: (nav: NavSection) => void
  setAnchorDate: (dateKey: string) => void
  jumpToToday: () => void
  stepCalendar: (direction: -1 | 1) => void
  setCalendarView: (view: CalendarViewMode) => Promise<void>
  toggleTheme: () => Promise<void>
  setTheme: (theme: ThemeMode) => Promise<void>
  setColorPalette: (palette: ColorPalette) => Promise<void>
  toggleSidebar: () => void
  toggleScratchpad: () => void
  selectTask: (taskId: string | null) => void
  selectNote: (noteId: string | null) => void
  setCommandPaletteOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  requestQuickAddFocus: () => void
  showToast: (message: string) => void
  clearToast: () => void

  // Dragging
  startDraggingTask: (task: Task, pointerX: number, pointerY: number) => void
  moveDraggingTask: (pointerX: number, pointerY: number) => void
  clearDraggingTask: () => void

  // Task IPC actions
  createTask: (input: CreateTaskInput) => Promise<Task>
  updateTask: (input: UpdateTaskInput) => Promise<Task>
  toggleTaskStatus: (id: string) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  rolloverOverdueTasks: () => Promise<void>

  // Note IPC actions
  ensureDailyNote: (dateKey: string) => Promise<Note>
  ensureTaskNote: (taskId: string) => Promise<Note>
  upsertNote: (input: UpsertNoteInput) => Promise<Note>
  createStandaloneNote: () => Promise<Note>
  deleteNote: (id: string) => Promise<void>

  // Settings & Sync
  updateSetting: (key: string, value: string) => Promise<void>
  setGCalStatus: (status: GCalSyncStatus) => void
  reloadTasks: () => Promise<void>
  syncGCalNow: () => Promise<GCalSyncStatus>
}

let toastTimer: ReturnType<typeof setTimeout> | null = null

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  color_palette: 'monochrome',
  calendar_view: '3day',
  gcal_calendar_id: '',
  gcal_sync_token: '',
  gcal_enabled: false,
  md_mirror_dir: ''
}

const DEFAULT_GCAL_STATUS: GCalSyncStatus = {
  state: 'disabled',
  lastSyncedAt: null,
  lastError: null,
  pendingCount: 0,
  hasKeyFile: false,
  serviceAccountEmail: null
}

function applyThemeToDom(theme: ThemeMode, palette?: ColorPalette): void {
  document.documentElement.setAttribute('data-theme', theme)
  if (palette) {
    document.documentElement.setAttribute('data-palette', palette)
  }
}

export const useJotStore = create<JotStoreState>((set, get) => ({
  isLoaded: false,
  tasks: [],
  notes: [],
  settings: DEFAULT_SETTINGS,
  gcalStatus: DEFAULT_GCAL_STATUS,

  activeNav: 'today',
  anchorDate: getTodayKey(),
  sidebarOpen: true,
  scratchpadOpen: true,
  selectedTaskId: null,
  selectedNoteId: null,
  commandPaletteOpen: false,
  settingsOpen: false,
  quickAddFocusTick: 0,
  toastMessage: null,

  draggingTask: null,

  hydrate: async () => {
    const today = getTodayKey()
    const [tasks, notes, settings, gcalStatus] = await Promise.all([
      window.api.tasks.list(),
      window.api.notes.list(),
      window.api.settings.getAll(),
      window.api.gcal.getStatus()
    ])
    applyThemeToDom(settings.theme, settings.color_palette)

    // Ensure today's daily scratchpad exists
    let hydratedNotes = notes
    if (!notes.some((n) => n.kind === 'daily' && n.daily_date === today)) {
      const daily = await window.api.notes.getDaily(today)
      hydratedNotes = [daily, ...notes]
    }

    const firstNote = hydratedNotes.find((n) => n.is_pinned) ?? hydratedNotes[0] ?? null

    set({
      isLoaded: true,
      tasks,
      notes: hydratedNotes,
      settings,
      gcalStatus,
      selectedNoteId: get().selectedNoteId ?? firstNote?.id ?? null
    })
  },

  setActiveNav: (nav) => set({ activeNav: nav }),

  setAnchorDate: (dateKey) => set({ anchorDate: dateKey }),

  jumpToToday: () => set({ anchorDate: getTodayKey() }),

  stepCalendar: (direction) => {
    const { anchorDate, settings } = get()
    const step = settings.calendar_view === 'day' ? 1 : settings.calendar_view === '3day' ? 3 : 7
    set({ anchorDate: addDaysToKey(anchorDate, direction * step) })
  },

  setCalendarView: async (view) => {
    set((s) => ({ settings: { ...s.settings, calendar_view: view } }))
    const updated = await window.api.settings.set('calendar_view', view)
    set({ settings: updated })
  },

  toggleTheme: async () => {
    const next: ThemeMode = get().settings.theme === 'dark' ? 'light' : 'dark'
    await get().setTheme(next)
  },

  setTheme: async (theme) => {
    applyThemeToDom(theme)
    set((s) => ({ settings: { ...s.settings, theme } }))
    const updated = await window.api.settings.set('theme', theme)
    set({ settings: updated })
  },

  setColorPalette: async (palette) => {
    document.documentElement.setAttribute('data-palette', palette)
    set((s) => ({ settings: { ...s.settings, color_palette: palette } }))
    const updated = await window.api.settings.set('color_palette', palette)
    set({ settings: updated })
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleScratchpad: () => set((s) => ({ scratchpadOpen: !s.scratchpadOpen })),
  selectTask: (taskId) => set({ selectedTaskId: taskId }),
  selectNote: (noteId) => set({ selectedNoteId: noteId }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  requestQuickAddFocus: () => set((s) => ({ quickAddFocusTick: s.quickAddFocusTick + 1 })),

  showToast: (message) => {
    if (toastTimer) clearTimeout(toastTimer)
    set({ toastMessage: message })
    toastTimer = setTimeout(() => {
      set({ toastMessage: null })
      toastTimer = null
    }, 2400)
  },

  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer)
    set({ toastMessage: null })
  },

  startDraggingTask: (task, pointerX, pointerY) =>
    set({ draggingTask: { task, pointerX, pointerY } }),

  moveDraggingTask: (pointerX, pointerY) =>
    set((s) => (s.draggingTask ? { draggingTask: { ...s.draggingTask, pointerX, pointerY } } : s)),

  clearDraggingTask: () => set({ draggingTask: null }),

  createTask: async (input) => {
    const created = await window.api.tasks.create(input)
    set((s) => ({ tasks: [created, ...s.tasks] }))
    return created
  },

  updateTask: async (input) => {
    // Optimistic patch for snappy drag/resize & checkbox feedback
    const prevTasks = get().tasks
    set({
      tasks: prevTasks.map((t) => (t.id === input.id ? { ...t, ...input } : t))
    })
    try {
      const updated = await window.api.tasks.update(input)
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === updated.id ? updated : t)),
        // Keep linked task note title synced in memory
        notes:
          input.title !== undefined
            ? s.notes.map((n) => (n.task_id === updated.id ? { ...n, title: updated.title } : n))
            : s.notes
      }))
      return updated
    } catch (err) {
      set({ tasks: prevTasks })
      throw err
    }
  },

  toggleTaskStatus: async (id) => {
    const task = get().tasks.find((t) => t.id === id)
    if (!task) return
    const nextStatus = task.status === 'done' ? 'todo' : 'done'
    await get().updateTask({ id, status: nextStatus })
  },

  deleteTask: async (id) => {
    await window.api.tasks.delete(id)
    set((s) => ({
      tasks: s.tasks.filter((t) => t.id !== id),
      notes: s.notes.filter((n) => n.task_id !== id),
      selectedTaskId: s.selectedTaskId === id ? null : s.selectedTaskId
    }))
  },

  rolloverOverdueTasks: async () => {
    const today = getTodayKey()
    const updatedTasks = await window.api.tasks.rollover(today)
    set({ tasks: updatedTasks })
    get().showToast('Rolled unfinished tasks over to Today')
  },

  ensureDailyNote: async (dateKey) => {
    const existing = get().notes.find((n) => n.kind === 'daily' && n.daily_date === dateKey)
    if (existing) return existing
    const note = await window.api.notes.getDaily(dateKey)
    set((s) => {
      if (s.notes.some((n) => n.id === note.id)) return s
      return { notes: [note, ...s.notes] }
    })
    return note
  },

  ensureTaskNote: async (taskId) => {
    const existing = get().notes.find((n) => n.kind === 'task' && n.task_id === taskId)
    if (existing) return existing
    const note = await window.api.notes.getByTask(taskId)
    set((s) => {
      if (s.notes.some((n) => n.id === note.id)) return s
      return { notes: [note, ...s.notes] }
    })
    return note
  },

  upsertNote: async (input) => {
    const saved = await window.api.notes.upsert(input)
    set((s) => {
      const exists = s.notes.some((n) => n.id === saved.id)
      const nextNotes = exists
        ? s.notes.map((n) => (n.id === saved.id ? saved : n))
        : [saved, ...s.notes]
      return { notes: nextNotes }
    })
    return saved
  },

  createStandaloneNote: async () => {
    const created = await window.api.notes.upsert({
      kind: 'standalone',
      title: 'Untitled Note',
      content_md: '',
      tags: [],
      is_pinned: false
    })
    set((s) => ({
      notes: [created, ...s.notes.filter((n) => n.id !== created.id)],
      selectedNoteId: created.id,
      activeNav: 'notes'
    }))
    return created
  },

  deleteNote: async (id) => {
    await window.api.notes.delete(id)
    set((s) => {
      const remaining = s.notes.filter((n) => n.id !== id)
      return {
        notes: remaining,
        selectedNoteId: s.selectedNoteId === id ? (remaining[0]?.id ?? null) : s.selectedNoteId
      }
    })
  },

  updateSetting: async (key, value) => {
    const updated = await window.api.settings.set(key, value)
    if (key === 'theme' || key === 'color_palette') {
      applyThemeToDom(updated.theme, updated.color_palette)
    }
    set({ settings: updated })
  },

  setGCalStatus: (status) => set({ gcalStatus: status }),

  reloadTasks: async () => {
    const tasks = await window.api.tasks.list()
    set({ tasks })
  },

  syncGCalNow: async () => {
    const status = await window.api.gcal.syncNow()
    set({ gcalStatus: status })
    if (status.state === 'synced') {
      get().showToast('Google Calendar synced')
    } else if (status.state === 'offline') {
      get().showToast('Offline — changes queued for sync')
    } else if (status.state === 'error' && status.lastError) {
      get().showToast(`Sync error: ${status.lastError}`)
    }
    return status
  }
}))
