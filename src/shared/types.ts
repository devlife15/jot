export type TaskStatus = 'todo' | 'done'

export type TaskCategory = 'mint' | 'lavender' | 'sky' | 'amber' | 'rose'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export type HabitKind = 'boolean' | 'count'

export interface Habit {
  id: string
  name: string
  cue: string
  color: string // Hex accent color
  kind: HabitKind
  target_value: number | null // e.g. 30 pages (optional for count habits)
  unit: string // e.g. 'pages', 'mins'
  created_at: string
  updated_at: string
}

export interface CreateHabitInput {
  name: string
  cue?: string
  color?: string
  kind?: HabitKind
  target_value?: number | null
  unit?: string
}

export interface UpdateHabitInput {
  id: string
  name?: string
  cue?: string
  color?: string
  kind?: HabitKind
  target_value?: number | null
  unit?: string
}

export interface HabitLog {
  habit_id: string
  log_date: string // 'YYYY-MM-DD'
  value: number // 1 for boolean, >0 for count
  updated_at: string
}

export type ProjectStatus = 'active' | 'completed'

export interface Project {
  id: string
  name: string
  description: string
  color: string // Hex color string
  status: ProjectStatus
  target_date: string | null // 'YYYY-MM-DD'
  created_at: string
  updated_at: string
}

export interface CreateProjectInput {
  name: string
  description?: string
  color?: string
  target_date?: string | null
}

export interface UpdateProjectInput {
  id: string
  name?: string
  description?: string
  color?: string
  status?: ProjectStatus
  target_date?: string | null
}

export interface Task {
  id: string
  title: string
  status: TaskStatus
  category: TaskCategory | null
  tag: string | null
  duration_min: number | null
  due_date: string | null // 'YYYY-MM-DD'
  end_date: string | null // 'YYYY-MM-DD' inclusive end date for multi-day tasks
  scheduled_start: string | null // ISO-8601 local/UTC timestamp
  scheduled_end: string | null // ISO-8601 timestamp
  subtasks: Subtask[]
  google_event_id: string | null
  is_external_gcal: boolean
  routine_id: string | null
  occurrence_date: string | null // 'YYYY-MM-DD'
  project_id: string | null
  created_at: string
  updated_at: string
}

export type RecurrenceType = 'daily' | 'weekdays' | 'weekly' | 'monthly'

export interface Routine {
  id: string
  title: string
  category: TaskCategory
  tag: string | null
  duration_min: number
  default_start_time: string | null // 'HH:MM' 24h local time, or null
  subtasks: string[]
  recurrence_type: RecurrenceType
  interval: number
  weekdays: number[] // 0=Sun..6=Sat
  month_day: number | null // 1..31
  start_date: string // 'YYYY-MM-DD'
  active: boolean
  created_at: string
  updated_at: string
}

export interface CreateRoutineInput {
  title: string
  category?: TaskCategory
  tag?: string | null
  duration_min?: number
  default_start_time?: string | null
  subtasks?: string[]
  recurrence_type: RecurrenceType
  interval?: number
  weekdays?: number[]
  month_day?: number | null
  start_date?: string
  active?: boolean
  link_task_id?: string | null
}

export interface UpdateRoutineInput {
  id: string
  title?: string
  category?: TaskCategory
  tag?: string | null
  duration_min?: number
  default_start_time?: string | null
  subtasks?: string[]
  recurrence_type?: RecurrenceType
  interval?: number
  weekdays?: number[]
  month_day?: number | null
  start_date?: string
  active?: boolean
}

export interface RoutineMutationResult {
  routine: Routine
  tasks: Task[]
}

export interface CreateTaskInput {
  title: string
  status?: TaskStatus
  category?: TaskCategory | null
  tag?: string | null
  duration_min?: number | null
  due_date?: string | null
  end_date?: string | null
  scheduled_start?: string | null
  scheduled_end?: string | null
  subtasks?: Subtask[]
  project_id?: string | null
}

export interface UpdateTaskInput {
  id: string
  title?: string
  status?: TaskStatus
  category?: TaskCategory | null
  tag?: string | null
  duration_min?: number | null
  due_date?: string | null
  end_date?: string | null
  scheduled_start?: string | null
  scheduled_end?: string | null
  subtasks?: Subtask[]
  project_id?: string | null
}

export type NoteKind = 'daily' | 'task' | 'standalone'

export interface Note {
  id: string
  kind: NoteKind
  title: string
  content_md: string
  daily_date: string | null // 'YYYY-MM-DD'
  task_id: string | null
  tags: string[]
  is_pinned: boolean
  created_at: string
  updated_at: string
}

export interface UpsertNoteInput {
  id?: string
  kind: NoteKind
  title?: string
  content_md: string
  daily_date?: string | null
  task_id?: string | null
  tags?: string[]
  is_pinned?: boolean
}

export type ThemeMode = 'dark' | 'light'

export type ColorPalette =
  'indigo' | 'emerald' | 'cobalt' | 'teal' | 'violet' | 'rose' | 'copper' | 'coral'

export type CalendarViewMode = 'day' | '3day' | 'week'

export type NavSection =
  | 'inbox'
  | 'today'
  | 'overdue'
  | 'upcoming'
  | 'planner'
  | 'projects'
  | 'routines'
  | 'habits'
  | 'calendar'
  | 'notes'

export interface CustomQuote {
  id: string
  text: string
  author: string
}

export interface AppSettings {
  theme: ThemeMode
  color_palette: ColorPalette
  calendar_view: CalendarViewMode
  gcal_calendar_id: string
  gcal_sync_token: string
  gcal_enabled: boolean
  md_mirror_dir: string
  notifications_enabled: boolean
  daily_quote_enabled: boolean
  custom_quotes: CustomQuote[]
}

export interface FocusSessionState {
  active: boolean
  paused: boolean
  taskId: string | null
  title: string
  totalSeconds: number
  remainingSeconds: number
}

export interface QuickCapturePayload {
  mode: 'task' | 'note'
  text: string
  destination?: 'today' | 'inbox'
}

export interface MirrorSelectResult {
  ok: boolean
  cancelled?: boolean
  dir?: string
  count?: number
  error?: string
}

export interface BackupExportResult {
  ok: boolean
  cancelled?: boolean
  path?: string
  error?: string
}

export type GCalSyncState = 'disabled' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface GCalSyncStatus {
  state: GCalSyncState
  lastSyncedAt: string | null
  lastError: string | null
  pendingCount: number
  hasKeyFile: boolean
  serviceAccountEmail: string | null
}

export interface GCalImportKeyResult {
  ok: boolean
  cancelled?: boolean
  email?: string
  error?: string
}

export interface GCalTestResult {
  ok: boolean
  summary?: string
  error?: string
}

export interface JotAPI {
  tasks: {
    list: () => Promise<Task[]>
    create: (input: CreateTaskInput) => Promise<Task>
    update: (input: UpdateTaskInput) => Promise<Task>
    delete: (id: string) => Promise<boolean>
    rollover: (todayDate: string) => Promise<Task[]>
  }
  routines: {
    list: () => Promise<Routine[]>
    create: (input: CreateRoutineInput) => Promise<RoutineMutationResult>
    update: (input: UpdateRoutineInput) => Promise<RoutineMutationResult>
    delete: (id: string) => Promise<{ ok: boolean; tasks: Task[] }>
    materialize: () => Promise<Task[]>
  }
  projects: {
    list: () => Promise<Project[]>
    create: (input: CreateProjectInput) => Promise<Project>
    update: (input: UpdateProjectInput) => Promise<Project>
    delete: (id: string) => Promise<boolean>
  }
  habits: {
    list: () => Promise<Habit[]>
    create: (input: CreateHabitInput) => Promise<Habit>
    update: (input: UpdateHabitInput) => Promise<Habit>
    delete: (id: string) => Promise<boolean>
    listLogs: () => Promise<HabitLog[]>
    setLog: (habitId: string, logDate: string, value: number) => Promise<HabitLog | null>
  }
  notes: {
    list: () => Promise<Note[]>
    getDaily: (date: string) => Promise<Note>
    getByTask: (taskId: string) => Promise<Note>
    upsert: (input: UpsertNoteInput) => Promise<Note>
    delete: (id: string) => Promise<boolean>
    onNotesChanged: (callback: () => void) => () => void
  }
  settings: {
    getAll: () => Promise<AppSettings>
    getKey: (key: string) => Promise<string | null>
    set: (key: string, value: string) => Promise<AppSettings>
  }
  gcal: {
    getStatus: () => Promise<GCalSyncStatus>
    importKey: () => Promise<GCalImportKeyResult>
    removeKey: () => Promise<GCalSyncStatus>
    testConnection: (calendarId?: string) => Promise<GCalTestResult>
    syncNow: () => Promise<GCalSyncStatus>
    fullResync: () => Promise<GCalSyncStatus>
    onStatusChanged: (callback: (status: GCalSyncStatus) => void) => () => void
    onTasksChanged: (callback: () => void) => () => void
  }
  focus: {
    getState: () => Promise<FocusSessionState>
    start: (input: {
      taskId?: string | null
      title: string
      durationMin: number
    }) => Promise<FocusSessionState>
    togglePause: () => Promise<FocusSessionState>
    addMinutes: (minutes: number) => Promise<FocusSessionState>
    stop: () => Promise<FocusSessionState>
    onStateChanged: (callback: (state: FocusSessionState) => void) => () => void
  }
  quickCapture: {
    submit: (payload: QuickCapturePayload) => Promise<{ ok: boolean }>
    hide: () => Promise<void>
  }
  mirror: {
    selectDir: () => Promise<MirrorSelectResult>
    clearDir: () => Promise<void>
    syncAll: () => Promise<{ ok: boolean; count: number; error?: string }>
    openDir: () => Promise<void>
  }
  backup: {
    exportSqlite: () => Promise<BackupExportResult>
    exportJson: () => Promise<BackupExportResult>
  }
}

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; color: string; shortLabel: string }
> = {
  mint: { label: 'Deep Work', shortLabel: 'Deep Work', color: 'var(--block-mint-dot)' },
  lavender: {
    label: 'Routine / Meetings',
    shortLabel: 'Meetings',
    color: 'var(--block-lavender-dot)'
  },
  sky: { label: 'Personal / Breaks', shortLabel: 'Personal', color: 'var(--block-sky-dot)' },
  amber: { label: 'Admin / Errands', shortLabel: 'Admin', color: 'var(--block-amber-dot)' },
  rose: { label: 'Urgent / Deadlines', shortLabel: 'Urgent', color: 'var(--block-rose-dot)' }
}
