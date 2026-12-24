export type TaskStatus = 'todo' | 'done'

export type TaskCategory = 'mint' | 'lavender' | 'sky' | 'amber' | 'rose'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  status: TaskStatus
  category: TaskCategory
  tag: string | null
  duration_min: number
  due_date: string | null // 'YYYY-MM-DD'
  scheduled_start: string | null // ISO-8601 local/UTC timestamp
  scheduled_end: string | null // ISO-8601 timestamp
  subtasks: Subtask[]
  google_event_id: string | null
  is_external_gcal: boolean
  created_at: string
  updated_at: string
}

export interface CreateTaskInput {
  title: string
  status?: TaskStatus
  category?: TaskCategory
  tag?: string | null
  duration_min?: number
  due_date?: string | null
  scheduled_start?: string | null
  scheduled_end?: string | null
  subtasks?: Subtask[]
}

export interface UpdateTaskInput {
  id: string
  title?: string
  status?: TaskStatus
  category?: TaskCategory
  tag?: string | null
  duration_min?: number
  due_date?: string | null
  scheduled_start?: string | null
  scheduled_end?: string | null
  subtasks?: Subtask[]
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

export type ColorPalette = 'monochrome' | 'indigo' | 'paper' | 'coral' | 'emerald'

export type CalendarViewMode = 'day' | '3day' | 'week'

export type NavSection = 'inbox' | 'today' | 'upcoming' | 'calendar' | 'notes'

export interface AppSettings {
  theme: ThemeMode
  color_palette: ColorPalette
  calendar_view: CalendarViewMode
  gcal_calendar_id: string
  gcal_sync_token: string
  gcal_enabled: boolean
  md_mirror_dir: string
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
  notes: {
    list: () => Promise<Note[]>
    getDaily: (date: string) => Promise<Note>
    getByTask: (taskId: string) => Promise<Note>
    upsert: (input: UpsertNoteInput) => Promise<Note>
    delete: (id: string) => Promise<boolean>
  }
  settings: {
    getAll: () => Promise<AppSettings>
    set: (key: string, value: string) => Promise<AppSettings>
  }
  gcal: {
    getStatus: () => Promise<GCalSyncStatus>
    importKey: () => Promise<GCalImportKeyResult>
    removeKey: () => Promise<GCalSyncStatus>
    testConnection: (calendarId?: string) => Promise<GCalTestResult>
    syncNow: () => Promise<GCalSyncStatus>
    onStatusChanged: (callback: (status: GCalSyncStatus) => void) => () => void
    onTasksChanged: (callback: () => void) => () => void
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
