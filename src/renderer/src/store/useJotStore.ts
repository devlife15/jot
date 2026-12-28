import { create } from 'zustand'
import type {
  AppSettings,
  CalendarViewMode,
  ColorPalette,
  CreateHabitInput,
  CreateProjectInput,
  CreateRoutineInput,
  CreateTaskInput,
  FocusSessionState,
  GCalSyncStatus,
  Habit,
  HabitLog,
  NavSection,
  Note,
  Project,
  Routine,
  Task,
  ThemeMode,
  UpdateHabitInput,
  UpdateProjectInput,
  UpdateRoutineInput,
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
  projects: Project[]
  routines: Routine[]
  habits: Habit[]
  habitLogs: HabitLog[]
  notes: Note[]
  settings: AppSettings
  gcalStatus: GCalSyncStatus
  focusState: FocusSessionState

  activeNav: NavSection
  anchorDate: string
  sidebarOpen: boolean
  scratchpadOpen: boolean
  selectedTaskId: string | null
  selectedProjectId: string | null
  selectedNoteId: string | null
  commandPaletteOpen: boolean
  settingsOpen: boolean
  focusPopoverOpen: boolean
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
  selectProject: (projectId: string | null) => void
  selectNote: (noteId: string | null) => void
  setCommandPaletteOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setFocusPopoverOpen: (open: boolean) => void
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

  // Routine IPC actions
  createRoutine: (input: CreateRoutineInput) => Promise<Routine>
  updateRoutine: (input: UpdateRoutineInput) => Promise<Routine>
  toggleRoutineActive: (id: string) => Promise<void>
  deleteRoutine: (id: string) => Promise<void>
  reloadRoutines: () => Promise<void>

  // Project IPC actions
  createProject: (input: CreateProjectInput) => Promise<Project>
  updateProject: (input: UpdateProjectInput) => Promise<Project>
  deleteProject: (id: string) => Promise<void>

  // Habit IPC actions
  createHabit: (input: CreateHabitInput) => Promise<Habit>
  updateHabit: (input: UpdateHabitInput) => Promise<Habit>
  deleteHabit: (id: string) => Promise<void>
  setHabitLog: (habitId: string, logDate: string, value: number) => Promise<void>

  // Note IPC actions
  ensureDailyNote: (dateKey: string) => Promise<Note>
  ensureTaskNote: (taskId: string) => Promise<Note>
  upsertNote: (input: UpsertNoteInput) => Promise<Note>
  createStandaloneNote: () => Promise<Note>
  deleteNote: (id: string) => Promise<void>

  // Settings, Sync & Desktop Superpowers
  updateSetting: (key: string, value: string) => Promise<void>
  reloadSettings: () => Promise<void>
  setGCalStatus: (status: GCalSyncStatus) => void
  reloadTasks: () => Promise<void>
  reloadNotes: () => Promise<void>
  syncGCalNow: () => Promise<GCalSyncStatus>
  setFocusState: (state: FocusSessionState) => void
  startFocus: (input: {
    taskId?: string | null
    title: string
    durationMin: number
  }) => Promise<void>
  toggleFocusPause: () => Promise<void>
  addFocusMinutes: (minutes: number) => Promise<void>
  stopFocus: () => Promise<void>
}

let toastTimer: ReturnType<typeof setTimeout> | null = null

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  color_palette: 'indigo',
  calendar_view: '3day',
  gcal_calendar_id: '',
  gcal_sync_token: '',
  gcal_enabled: false,
  md_mirror_dir: '',
  notifications_enabled: true,
  daily_quote_enabled: true,
  custom_quotes: []
}

const DEFAULT_FOCUS_STATE: FocusSessionState = {
  active: false,
  paused: false,
  taskId: null,
  title: '',
  totalSeconds: 0,
  remainingSeconds: 0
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
  projects: [],
  routines: [],
  habits: [],
  habitLogs: [],
  notes: [],
  settings: DEFAULT_SETTINGS,
  gcalStatus: DEFAULT_GCAL_STATUS,
  focusState: DEFAULT_FOCUS_STATE,

  activeNav: 'today',
  anchorDate: getTodayKey(),
  sidebarOpen: true,
  scratchpadOpen: true,
  selectedTaskId: null,
  selectedProjectId: null,
  selectedNoteId: null,
  commandPaletteOpen: false,
  settingsOpen: false,
  focusPopoverOpen: false,
  quickAddFocusTick: 0,
  toastMessage: null,

  draggingTask: null,

  hydrate: async () => {
    const [tasks, projects, routines, habits, habitLogs, notes, settings, gcalStatus, focusState] =
      await Promise.all([
        window.api.tasks.list(),
        window.api.projects.list(),
        window.api.routines.list(),
        window.api.habits.list(),
        window.api.habits.listLogs(),
        window.api.notes.list(),
        window.api.settings.getAll(),
        window.api.gcal.getStatus(),
        window.api.focus.getState()
      ])
    applyThemeToDom(settings.theme, settings.color_palette)

    const firstNote = notes.find((n) => n.is_pinned) ?? notes[0] ?? null
    const firstProject = projects.find((p) => p.status === 'active') ?? projects[0] ?? null

    set({
      isLoaded: true,
      tasks,
      projects,
      routines,
      habits,
      habitLogs,
      notes,
      settings,
      gcalStatus,
      focusState,
      selectedProjectId: get().selectedProjectId ?? firstProject?.id ?? null,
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
  selectProject: (projectId) => set({ selectedProjectId: projectId }),
  selectNote: (noteId) => set({ selectedNoteId: noteId }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setFocusPopoverOpen: (open) => set({ focusPopoverOpen: open }),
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

  createRoutine: async (input) => {
    const { routine, tasks } = await window.api.routines.create(input)
    set((s) => ({
      routines: [...s.routines, routine],
      tasks
    }))
    get().showToast(`Routine "${routine.title}" saved`)
    return routine
  },

  updateRoutine: async (input) => {
    const { routine, tasks } = await window.api.routines.update(input)
    set((s) => ({
      routines: s.routines.map((r) => (r.id === routine.id ? routine : r)),
      tasks
    }))
    return routine
  },

  toggleRoutineActive: async (id) => {
    const routine = get().routines.find((r) => r.id === id)
    if (!routine) return
    const nextActive = !routine.active
    await get().updateRoutine({ id, active: nextActive })
    get().showToast(nextActive ? `Resumed "${routine.title}"` : `Paused "${routine.title}"`)
  },

  deleteRoutine: async (id) => {
    const routine = get().routines.find((r) => r.id === id)
    const { tasks } = await window.api.routines.delete(id)
    set((s) => ({
      routines: s.routines.filter((r) => r.id !== id),
      tasks
    }))
    if (routine) {
      get().showToast(`Deleted routine "${routine.title}"`)
    }
  },

  reloadRoutines: async () => {
    const routines = await window.api.routines.list()
    set({ routines })
  },

  createProject: async (input) => {
    const created = await window.api.projects.create(input)
    set((s) => ({
      projects: [created, ...s.projects],
      selectedProjectId: created.id
    }))
    get().showToast(`Project "${created.name}" created`)
    return created
  },

  updateProject: async (input) => {
    const updated = await window.api.projects.update(input)
    set((s) => ({
      projects: s.projects.map((p) => (p.id === updated.id ? updated : p))
    }))
    return updated
  },

  deleteProject: async (id) => {
    const existing = get().projects.find((p) => p.id === id)
    await window.api.projects.delete(id)
    set((s) => {
      const remaining = s.projects.filter((p) => p.id !== id)
      return {
        projects: remaining,
        tasks: s.tasks.map((t) => (t.project_id === id ? { ...t, project_id: null } : t)),
        selectedProjectId:
          s.selectedProjectId === id
            ? (remaining.find((p) => p.status === 'active')?.id ?? remaining[0]?.id ?? null)
            : s.selectedProjectId
      }
    })
    if (existing) {
      get().showToast(`Deleted project "${existing.name}"`)
    }
  },

  createHabit: async (input) => {
    const created = await window.api.habits.create(input)
    set((s) => ({ habits: [...s.habits, created] }))
    get().showToast(`Habit "${created.name}" created`)
    return created
  },

  updateHabit: async (input) => {
    const updated = await window.api.habits.update(input)
    set((s) => ({
      habits: s.habits.map((h) => (h.id === updated.id ? updated : h))
    }))
    return updated
  },

  deleteHabit: async (id) => {
    const existing = get().habits.find((h) => h.id === id)
    await window.api.habits.delete(id)
    set((s) => ({
      habits: s.habits.filter((h) => h.id !== id),
      habitLogs: s.habitLogs.filter((l) => l.habit_id !== id)
    }))
    if (existing) {
      get().showToast(`Deleted habit "${existing.name}"`)
    }
  },

  setHabitLog: async (habitId, logDate, value) => {
    const prevLogs = get().habitLogs
    const nowIso = new Date().toISOString()
    // Optimistic update for instant tactile feedback
    set((s) => {
      const filtered = s.habitLogs.filter(
        (l) => !(l.habit_id === habitId && l.log_date === logDate)
      )
      if (value <= 0) return { habitLogs: filtered }
      return {
        habitLogs: [
          ...filtered,
          { habit_id: habitId, log_date: logDate, value, updated_at: nowIso }
        ]
      }
    })
    try {
      const saved = await window.api.habits.setLog(habitId, logDate, value)
      set((s) => {
        const filtered = s.habitLogs.filter(
          (l) => !(l.habit_id === habitId && l.log_date === logDate)
        )
        return { habitLogs: saved ? [...filtered, saved] : filtered }
      })
    } catch (err) {
      set({ habitLogs: prevLogs })
      throw err
    }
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

  reloadSettings: async () => {
    const updated = await window.api.settings.getAll()
    applyThemeToDom(updated.theme, updated.color_palette)
    set({ settings: updated })
  },

  setGCalStatus: (status) => set({ gcalStatus: status }),

  reloadTasks: async () => {
    const tasks = await window.api.tasks.list()
    set({ tasks })
  },

  reloadNotes: async () => {
    const notes = await window.api.notes.list()
    set({ notes })
  },

  syncGCalNow: async () => {
    const status = await window.api.gcal.syncNow()
    set({ gcalStatus: status })
    if (status.state === 'synced') {
      get().showToast('Google Calendar synced')
    } else if (status.state === 'offline') {
      get().showToast('Offline: changes queued for sync')
    } else if (status.state === 'error' && status.lastError) {
      get().showToast(`Sync error: ${status.lastError}`)
    }
    return status
  },

  setFocusState: (focusState) => set({ focusState }),

  startFocus: async (input) => {
    const next = await window.api.focus.start(input)
    set({ focusState: next, focusPopoverOpen: true })
  },

  toggleFocusPause: async () => {
    const next = await window.api.focus.togglePause()
    set({ focusState: next })
  },

  addFocusMinutes: async (minutes) => {
    const next = await window.api.focus.addMinutes(minutes)
    set({ focusState: next })
  },

  stopFocus: async () => {
    const next = await window.api.focus.stop()
    set({ focusState: next })
  }
}))
