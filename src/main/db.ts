import Database from 'better-sqlite3'
import { app } from 'electron'
import { randomUUID } from 'crypto'
import { join } from 'path'
import type {
  AppSettings,
  CalendarViewMode,
  ColorPalette,
  CreateHabitInput,
  CreateProjectInput,
  CreateRoutineInput,
  CreateTaskInput,
  CustomQuote,
  Habit,
  HabitKind,
  HabitLog,
  Note,
  NoteKind,
  Project,
  ProjectStatus,
  RecurrenceType,
  Routine,
  Subtask,
  Task,
  TaskCategory,
  TaskStatus,
  ThemeMode,
  UpdateHabitInput,
  UpdateProjectInput,
  UpdateRoutineInput,
  UpdateTaskInput,
  UpsertNoteInput
} from '@shared/types'
import { addDaysToDateKey, doesRoutineMatchDate } from '@shared/recurrence'

interface TaskRow {
  id: string
  title: string
  status: string
  category: string | null
  tag: string | null
  duration_min: number
  due_date: string | null
  end_date?: string | null
  scheduled_start: string | null
  scheduled_end: string | null
  subtasks: string
  google_event_id: string | null
  is_external_gcal: number
  routine_id?: string | null
  occurrence_date?: string | null
  project_id?: string | null
  created_at: string
  updated_at: string
}

interface ProjectRow {
  id: string
  name: string
  description: string | null
  color: string | null
  status: string
  target_date: string | null
  created_at: string
  updated_at: string
}

interface HabitRow {
  id: string
  name: string
  cue: string | null
  color: string | null
  kind: string
  target_value: number | null
  unit: string | null
  created_at: string
  updated_at: string
}

interface HabitLogRow {
  habit_id: string
  log_date: string
  value: number
  updated_at: string
}

interface RoutineRow {
  id: string
  title: string
  category: string | null
  tag: string | null
  duration_min: number
  default_start_time: string | null
  subtasks: string
  recurrence_type: string
  interval: number
  weekdays: string
  month_day: number | null
  start_date: string
  active: number
  created_at: string
  updated_at: string
}

interface NoteRow {
  id: string
  kind: string
  title: string | null
  content_md: string
  daily_date: string | null
  task_id: string | null
  tags: string
  is_pinned: number
  created_at: string
  updated_at: string
}

interface SettingRow {
  key: string
  value: string
}

export interface GCalOutboxRow {
  id: string
  task_id: string | null
  action: 'upsert' | 'delete'
  google_event_id: string | null
  created_at: string
}

let db: Database.Database | null = null

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    status: (row.status === 'done' ? 'done' : 'todo') as TaskStatus,
    category: row.category ? (row.category as TaskCategory) : null,
    tag: row.tag,
    duration_min: row.duration_min && row.duration_min > 0 ? row.duration_min : null,
    due_date: row.due_date,
    end_date: row.due_date && row.end_date && row.end_date > row.due_date ? row.end_date : null,
    scheduled_start: row.scheduled_start,
    scheduled_end: row.scheduled_end,
    subtasks: safeParseJson<Subtask[]>(row.subtasks, []),
    google_event_id: row.google_event_id,
    is_external_gcal: row.is_external_gcal === 1,
    routine_id: row.routine_id ?? null,
    occurrence_date: row.occurrence_date ?? null,
    project_id: row.project_id ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function rowToProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    color: row.color || '#6366F1',
    status: (row.status === 'completed' ? 'completed' : 'active') as ProjectStatus,
    target_date: row.target_date ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function rowToHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    cue: row.cue ?? '',
    color: row.color || '#6366F1',
    kind: (row.kind === 'count' ? 'count' : 'boolean') as HabitKind,
    target_value: row.target_value && row.target_value > 0 ? row.target_value : null,
    unit: row.unit ?? '',
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function rowToHabitLog(row: HabitLogRow): HabitLog {
  return {
    habit_id: row.habit_id,
    log_date: row.log_date,
    value: row.value,
    updated_at: row.updated_at
  }
}

function rowToRoutine(row: RoutineRow): Routine {
  const recType = row.recurrence_type
  const recurrence_type: RecurrenceType =
    recType === 'daily' || recType === 'weekdays' || recType === 'weekly' || recType === 'monthly'
      ? recType
      : 'daily'

  return {
    id: row.id,
    title: row.title,
    category: (row.category || 'mint') as TaskCategory,
    tag: row.tag,
    duration_min: row.duration_min ?? 30,
    default_start_time: row.default_start_time ?? null,
    subtasks: safeParseJson<string[]>(row.subtasks, []),
    recurrence_type,
    interval: Math.max(1, row.interval ?? 1),
    weekdays: safeParseJson<number[]>(row.weekdays, []),
    month_day: row.month_day ?? null,
    start_date: row.start_date,
    active: row.active !== 0,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function rowToNote(row: NoteRow): Note {
  return {
    id: row.id,
    kind: row.kind as NoteKind,
    title: row.title ?? '',
    content_md: row.content_md ?? '',
    daily_date: row.daily_date,
    task_id: row.task_id,
    tags: safeParseJson<string[]>(row.tags, []),
    is_pinned: row.is_pinned === 1,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function makeLocalIso(date: Date, hour: number, minute: number): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0)
  return copy.toISOString()
}

export function initDatabase(): Database.Database {
  if (db) return db

  const dbPath = join(app.getPath('userData'), 'app.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'todo',
      category TEXT DEFAULT 'mint',
      tag TEXT,
      duration_min INTEGER NOT NULL DEFAULT 30,
      due_date TEXT,
      scheduled_start TEXT,
      scheduled_end TEXT,
      subtasks TEXT NOT NULL DEFAULT '[]',
      google_event_id TEXT UNIQUE,
      is_external_gcal INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT DEFAULT '',
      content_md TEXT NOT NULL DEFAULT '',
      daily_date TEXT UNIQUE,
      task_id TEXT UNIQUE REFERENCES tasks(id) ON DELETE CASCADE,
      tags TEXT NOT NULL DEFAULT '[]',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gcal_outbox (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      action TEXT NOT NULL,
      google_event_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'mint',
      tag TEXT,
      duration_min INTEGER NOT NULL DEFAULT 30,
      default_start_time TEXT,
      subtasks TEXT NOT NULL DEFAULT '[]',
      recurrence_type TEXT NOT NULL DEFAULT 'daily',
      interval INTEGER NOT NULL DEFAULT 1,
      weekdays TEXT NOT NULL DEFAULT '[]',
      month_day INTEGER,
      start_date TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_skips (
      routine_id TEXT NOT NULL,
      occurrence_date TEXT NOT NULL,
      PRIMARY KEY (routine_id, occurrence_date)
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6366F1',
      status TEXT NOT NULL DEFAULT 'active',
      target_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      cue TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6366F1',
      kind TEXT NOT NULL DEFAULT 'boolean',
      target_value REAL,
      unit TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habit_logs (
      habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      value REAL NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (habit_id, log_date)
    );
  `)

  // Safe schema migration for existing tasks tables
  const taskCols = db.prepare(`PRAGMA table_info(tasks)`).all() as Array<{ name: string }>
  const colNames = new Set(taskCols.map((c) => c.name))
  if (!colNames.has('routine_id')) {
    db.exec(`ALTER TABLE tasks ADD COLUMN routine_id TEXT`)
  }
  if (!colNames.has('occurrence_date')) {
    db.exec(`ALTER TABLE tasks ADD COLUMN occurrence_date TEXT`)
  }
  if (!colNames.has('project_id')) {
    db.exec(`ALTER TABLE tasks ADD COLUMN project_id TEXT`)
  }
  if (!colNames.has('end_date')) {
    db.exec(`ALTER TABLE tasks ADD COLUMN end_date TEXT`)
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_routine_occurrence
    ON tasks(routine_id, occurrence_date)
    WHERE routine_id IS NOT NULL AND occurrence_date IS NOT NULL
  `)

  seedInitialData(db)
  return db
}

function getDb(): Database.Database {
  if (!db) {
    return initDatabase()
  }
  return db
}

export function closeDatabase(): void {
  if (db) {
    db.close()
    db = null
  }
}

function seedInitialData(database: Database.Database): void {
  const initFlag = database
    .prepare(`SELECT value FROM app_settings WHERE key = 'initialized'`)
    .get() as SettingRow | undefined

  if (initFlag) return

  const now = new Date()
  const nowIso = now.toISOString()
  const todayStr = formatLocalDate(now)

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowStr = formatLocalDate(tomorrow)

  const insertSetting = database.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`
  )
  insertSetting.run('theme', 'dark')
  insertSetting.run('color_palette', 'indigo')
  insertSetting.run('calendar_view', '3day')
  insertSetting.run('gcal_enabled', 'false')
  insertSetting.run('gcal_calendar_id', '')
  insertSetting.run('gcal_sync_token', '')
  insertSetting.run('md_mirror_dir', '')
  insertSetting.run('notifications_enabled', 'true')
  insertSetting.run('daily_quote_enabled', 'true')
  insertSetting.run('custom_quotes', '[]')
  insertSetting.run('initialized', '1')

  const insertTask = database.prepare(`
    INSERT INTO tasks (
      id, title, status, category, tag, duration_min,
      due_date, scheduled_start, scheduled_end, subtasks,
      google_event_id, is_external_gcal, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)
  `)

  const deepWorkId = randomUUID()
  insertTask.run(
    deepWorkId,
    'Design architecture & API boundaries',
    'todo',
    'mint',
    'deep-work',
    90,
    todayStr,
    makeLocalIso(now, 9, 30),
    makeLocalIso(now, 11, 0),
    JSON.stringify([
      { id: randomUUID(), title: 'Review SQLite schema & indexes', done: true },
      { id: randomUUID(), title: 'Draft typed IPC channel contracts', done: false },
      { id: randomUUID(), title: 'Check offline edge cases', done: false }
    ]),
    nowIso,
    nowIso
  )

  insertTask.run(
    randomUUID(),
    'Weekly product sync',
    'todo',
    'lavender',
    'meetings',
    45,
    todayStr,
    makeLocalIso(now, 13, 0),
    makeLocalIso(now, 13, 45),
    '[]',
    nowIso,
    nowIso
  )

  insertTask.run(
    randomUUID(),
    'Walk & espresso reset',
    'todo',
    'sky',
    'personal',
    30,
    todayStr,
    makeLocalIso(now, 15, 30),
    makeLocalIso(now, 16, 0),
    '[]',
    nowIso,
    nowIso
  )

  insertTask.run(
    randomUUID(),
    'Pay quarterly invoices & file receipts',
    'todo',
    'amber',
    'admin',
    30,
    todayStr,
    null,
    null,
    '[]',
    nowIso,
    nowIso
  )

  insertTask.run(
    randomUUID(),
    'Finalize launch checklist before Friday',
    'todo',
    'rose',
    'urgent',
    60,
    tomorrowStr,
    null,
    null,
    '[]',
    nowIso,
    nowIso
  )

  insertTask.run(
    randomUUID(),
    'Read article on local-first software',
    'todo',
    'sky',
    'reading',
    25,
    null,
    null,
    null,
    '[]',
    nowIso,
    nowIso
  )

  const insertNote = database.prepare(`
    INSERT INTO notes (
      id, kind, title, content_md, daily_date, task_id, tags, is_pinned, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  insertNote.run(
    randomUUID(),
    'daily',
    `Daily Scratchpad - ${todayStr}`,
    [
      '### Quick thoughts for today',
      '',
      '- Drag any task from the list above onto the calendar grid to time-block it.',
      '- Highlight a line here and press **Ctrl/Cmd + Shift + T** to promote it into a task.',
      '- Press **C** anywhere to quick-add (try `Draft release notes 45m #deep`).'
    ].join('\n'),
    todayStr,
    null,
    JSON.stringify(['daily']),
    0,
    nowIso,
    nowIso
  )

  insertNote.run(
    randomUUID(),
    'task',
    'Design architecture & API boundaries',
    [
      'Keep the renderer completely decoupled from SQLite by exposing a narrow typed bridge in `preload/index.ts`.',
      '',
      '- All timestamps stored as ISO-8601 strings',
      '- Notes save automatically after 400ms of inactivity'
    ].join('\n'),
    null,
    deepWorkId,
    JSON.stringify(['architecture']),
    0,
    nowIso,
    nowIso
  )

  insertNote.run(
    randomUUID(),
    'standalone',
    'Welcome to Jot',
    [
      '# Welcome to Jot',
      '',
      'Your personal, **local-first** workspace for tasks, time-blocking, and Markdown notes.',
      '',
      '## Keyboard Shortcuts',
      '',
      '- **C**: Focus Quick Add task input',
      '- **Ctrl/Cmd + K**: Open Command Palette',
      '- **Ctrl/Cmd + Shift + T**: Promote selected text in Daily Scratchpad to a task',
      '- **Esc**: Close Detail Drawer or modals',
      '',
      '## Time Blocking Tips',
      '',
      '- Drag tasks onto any 15-minute slot on the grid.',
      '- Drag the bottom edge of a calendar block to resize its duration.',
      '- Double-click an empty calendar slot to create a block directly in place.'
    ].join('\n'),
    null,
    null,
    JSON.stringify(['guide', 'shortcuts']),
    1,
    nowIso,
    nowIso
  )
}

export function listTasks(): Task[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM tasks ORDER BY CASE WHEN status = 'done' THEN 1 ELSE 0 END, scheduled_start IS NULL, scheduled_start ASC, created_at DESC`
    )
    .all() as TaskRow[]
  return rows.map(rowToTask)
}

export function createTask(input: CreateTaskInput): Task {
  const id = randomUUID()
  const nowIso = new Date().toISOString()
  const status: TaskStatus = input.status ?? 'todo'
  const category: TaskCategory | null = input.category ?? null
  const durationMin =
    input.duration_min != null && input.duration_min > 0 ? Math.max(15, input.duration_min) : 0
  const dueDate = input.due_date ?? null
  const endDate = dueDate && input.end_date && input.end_date > dueDate ? input.end_date : null
  const subtasks = input.subtasks ?? []

  getDb()
    .prepare(
      `
      INSERT INTO tasks (
        id, title, status, category, tag, duration_min,
        due_date, end_date, scheduled_start, scheduled_end, subtasks,
        google_event_id, is_external_gcal, project_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?)
    `
    )
    .run(
      id,
      input.title.trim(),
      status,
      category,
      input.tag ?? null,
      durationMin,
      dueDate,
      endDate,
      input.scheduled_start ?? null,
      input.scheduled_end ?? null,
      JSON.stringify(subtasks),
      input.project_id ?? null,
      nowIso,
      nowIso
    )

  const row = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as TaskRow
  return rowToTask(row)
}

export function updateTask(input: UpdateTaskInput): Task {
  const existing = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(input.id) as
    TaskRow | undefined
  if (!existing) {
    throw new Error(`Task not found: ${input.id}`)
  }

  const current = rowToTask(existing)
  const nowIso = new Date().toISOString()

  const nextTitle = input.title !== undefined ? input.title.trim() || current.title : current.title
  const nextStatus = input.status ?? current.status
  const nextCategory = input.category !== undefined ? input.category : current.category
  const nextTag = input.tag !== undefined ? input.tag : current.tag
  const nextDuration =
    input.duration_min !== undefined
      ? input.duration_min != null && input.duration_min > 0
        ? Math.max(15, input.duration_min)
        : 0
      : (current.duration_min ?? 0)
  const nextDueDate = input.due_date !== undefined ? input.due_date : current.due_date
  const rawEndDate = input.end_date !== undefined ? input.end_date : current.end_date
  const nextEndDate = nextDueDate && rawEndDate && rawEndDate > nextDueDate ? rawEndDate : null
  const nextStart =
    input.scheduled_start !== undefined ? input.scheduled_start : current.scheduled_start
  const nextEnd = input.scheduled_end !== undefined ? input.scheduled_end : current.scheduled_end
  const nextSubtasks = input.subtasks !== undefined ? input.subtasks : current.subtasks
  const nextProjectId = input.project_id !== undefined ? input.project_id : current.project_id

  getDb()
    .prepare(
      `
      UPDATE tasks
      SET title = ?, status = ?, category = ?, tag = ?, duration_min = ?,
          due_date = ?, end_date = ?, scheduled_start = ?, scheduled_end = ?, subtasks = ?,
          project_id = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(
      nextTitle,
      nextStatus,
      nextCategory,
      nextTag,
      nextDuration,
      nextDueDate,
      nextEndDate,
      nextStart,
      nextEnd,
      JSON.stringify(nextSubtasks),
      nextProjectId,
      nowIso,
      input.id
    )

  // Keep linked task note title in sync if one exists
  if (input.title !== undefined) {
    getDb()
      .prepare(`UPDATE notes SET title = ?, updated_at = ? WHERE task_id = ?`)
      .run(nextTitle, nowIso, input.id)
  }

  const updated = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(input.id) as TaskRow
  return rowToTask(updated)
}

export function deleteTask(id: string): boolean {
  const database = getDb()
  const existing = database.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as
    TaskRow | undefined
  if (existing?.routine_id && existing.occurrence_date) {
    database
      .prepare(`INSERT OR IGNORE INTO routine_skips (routine_id, occurrence_date) VALUES (?, ?)`)
      .run(existing.routine_id, existing.occurrence_date)
  }
  const result = database.prepare(`DELETE FROM tasks WHERE id = ?`).run(id)
  return result.changes > 0
}

export function rolloverTasks(todayDate: string): Task[] {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET due_date = ?, updated_at = ?
      WHERE status = 'todo'
        AND routine_id IS NULL
        AND due_date IS NOT NULL
        AND due_date < ?
    `
    )
    .run(todayDate, nowIso, todayDate)
  return listTasks()
}

export function listNotes(): Note[] {
  const rows = getDb()
    .prepare(`SELECT * FROM notes ORDER BY is_pinned DESC, updated_at DESC`)
    .all() as NoteRow[]
  return rows.map(rowToNote)
}

export function getOrCreateDailyNote(date: string): Note {
  const existing = getDb()
    .prepare(`SELECT * FROM notes WHERE kind = 'daily' AND daily_date = ?`)
    .get(date) as NoteRow | undefined
  if (existing) return rowToNote(existing)

  const id = randomUUID()
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      INSERT INTO notes (
        id, kind, title, content_md, daily_date, task_id, tags, is_pinned, created_at, updated_at
      ) VALUES (?, 'daily', ?, '', ?, NULL, '["daily"]', 0, ?, ?)
    `
    )
    .run(id, `Daily Scratchpad - ${date}`, date, nowIso, nowIso)

  const created = getDb().prepare(`SELECT * FROM notes WHERE id = ?`).get(id) as NoteRow
  return rowToNote(created)
}

export function getOrCreateTaskNote(taskId: string): Note {
  const existing = getDb()
    .prepare(`SELECT * FROM notes WHERE kind = 'task' AND task_id = ?`)
    .get(taskId) as NoteRow | undefined
  if (existing) return rowToNote(existing)

  const task = getDb().prepare(`SELECT title FROM tasks WHERE id = ?`).get(taskId) as
    { title: string } | undefined

  const id = randomUUID()
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      INSERT INTO notes (
        id, kind, title, content_md, daily_date, task_id, tags, is_pinned, created_at, updated_at
      ) VALUES (?, 'task', ?, '', NULL, ?, '[]', 0, ?, ?)
    `
    )
    .run(id, task?.title ?? 'Task Note', taskId, nowIso, nowIso)

  const created = getDb().prepare(`SELECT * FROM notes WHERE id = ?`).get(id) as NoteRow
  return rowToNote(created)
}

export function upsertNote(input: UpsertNoteInput): Note {
  const database = getDb()
  const nowIso = new Date().toISOString()

  let existing: NoteRow | undefined
  if (input.id) {
    existing = database.prepare(`SELECT * FROM notes WHERE id = ?`).get(input.id) as
      NoteRow | undefined
  } else if (input.kind === 'daily' && input.daily_date) {
    existing = database
      .prepare(`SELECT * FROM notes WHERE kind = 'daily' AND daily_date = ?`)
      .get(input.daily_date) as NoteRow | undefined
  } else if (input.kind === 'task' && input.task_id) {
    existing = database
      .prepare(`SELECT * FROM notes WHERE kind = 'task' AND task_id = ?`)
      .get(input.task_id) as NoteRow | undefined
  }

  if (existing) {
    const current = rowToNote(existing)
    const nextTitle = input.title !== undefined ? input.title : current.title
    const nextTags = input.tags !== undefined ? input.tags : current.tags
    const nextPinned = input.is_pinned !== undefined ? input.is_pinned : current.is_pinned

    database
      .prepare(
        `
        UPDATE notes
        SET title = ?, content_md = ?, tags = ?, is_pinned = ?, updated_at = ?
        WHERE id = ?
      `
      )
      .run(
        nextTitle,
        input.content_md,
        JSON.stringify(nextTags),
        nextPinned ? 1 : 0,
        nowIso,
        existing.id
      )

    const updated = database.prepare(`SELECT * FROM notes WHERE id = ?`).get(existing.id) as NoteRow
    return rowToNote(updated)
  }

  const id = input.id ?? randomUUID()
  database
    .prepare(
      `
      INSERT INTO notes (
        id, kind, title, content_md, daily_date, task_id, tags, is_pinned, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      input.kind,
      input.title ?? (input.kind === 'standalone' ? 'Untitled Note' : ''),
      input.content_md ?? '',
      input.daily_date ?? null,
      input.task_id ?? null,
      JSON.stringify(input.tags ?? []),
      input.is_pinned ? 1 : 0,
      nowIso,
      nowIso
    )

  const created = database.prepare(`SELECT * FROM notes WHERE id = ?`).get(id) as NoteRow
  return rowToNote(created)
}

export function deleteNote(id: string): boolean {
  const result = getDb().prepare(`DELETE FROM notes WHERE id = ?`).run(id)
  return result.changes > 0
}

export function getAllSettings(): AppSettings {
  const rows = getDb().prepare(`SELECT key, value FROM app_settings`).all() as SettingRow[]
  const map = new Map(rows.map((r) => [r.key, r.value]))

  const theme = (map.get('theme') === 'light' ? 'light' : 'dark') as ThemeMode
  const rawPalette = map.get('color_palette')
  const colorPalette: ColorPalette =
    rawPalette === 'indigo' ||
    rawPalette === 'emerald' ||
    rawPalette === 'cobalt' ||
    rawPalette === 'teal' ||
    rawPalette === 'violet' ||
    rawPalette === 'rose' ||
    rawPalette === 'copper' ||
    rawPalette === 'coral'
      ? rawPalette
      : 'indigo'
  const rawView = map.get('calendar_view')
  const calendarView: CalendarViewMode =
    rawView === 'day' || rawView === 'week' || rawView === '3day' ? rawView : '3day'

  const rawQuotes = map.get('custom_quotes')
  const parsedQuotes = rawQuotes ? safeParseJson<CustomQuote[]>(rawQuotes, []) : []
  const customQuotes = Array.isArray(parsedQuotes)
    ? parsedQuotes.filter(
        (q): q is CustomQuote =>
          Boolean(q) && typeof q.id === 'string' && typeof q.text === 'string'
      )
    : []

  return {
    theme,
    color_palette: colorPalette,
    calendar_view: calendarView,
    gcal_calendar_id: map.get('gcal_calendar_id') ?? '',
    gcal_sync_token: map.get('gcal_sync_token') ?? '',
    gcal_enabled: map.get('gcal_enabled') === 'true',
    md_mirror_dir: map.get('md_mirror_dir') ?? '',
    notifications_enabled: map.get('notifications_enabled') !== 'false',
    daily_quote_enabled: map.get('daily_quote_enabled') !== 'false',
    custom_quotes: customQuotes
  }
}

export function getNoteById(id: string): Note | null {
  const row = getDb().prepare(`SELECT * FROM notes WHERE id = ?`).get(id) as NoteRow | undefined
  return row ? rowToNote(row) : null
}

export function findTaskNote(taskId: string): Note | null {
  const row = getDb()
    .prepare(`SELECT * FROM notes WHERE kind = 'task' AND task_id = ?`)
    .get(taskId) as NoteRow | undefined
  return row ? rowToNote(row) : null
}

export async function backupDatabaseToFile(destPath: string): Promise<void> {
  await getDb().backup(destPath)
}

export function getSettingKey(key: string): string | null {
  const row = getDb().prepare(`SELECT value FROM app_settings WHERE key = ?`).get(key) as
    SettingRow | undefined
  return row ? row.value : null
}

export function setSetting(key: string, value: string): AppSettings {
  getDb()
    .prepare(
      `
      INSERT INTO app_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `
    )
    .run(key, value)
  return getAllSettings()
}

// ============================================================================
// Google Calendar Sync Helpers
// ============================================================================

export function getTaskById(id: string): Task | null {
  const row = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as TaskRow | undefined
  return row ? rowToTask(row) : null
}

export function getTaskByGoogleEventId(googleEventId: string): Task | null {
  const row = getDb()
    .prepare(`SELECT * FROM tasks WHERE google_event_id = ?`)
    .get(googleEventId) as TaskRow | undefined
  return row ? rowToTask(row) : null
}

export function setTaskGoogleEventId(taskId: string, googleEventId: string | null): void {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(`UPDATE tasks SET google_event_id = ?, updated_at = ? WHERE id = ?`)
    .run(googleEventId, nowIso, taskId)
}

export function upsertExternalGCalEvent(params: {
  googleEventId: string
  title: string
  startIso: string
  endIso: string
  durationMin: number
  dueDate: string
}): void {
  const database = getDb()
  const nowIso = new Date().toISOString()
  const existing = database
    .prepare(`SELECT id FROM tasks WHERE google_event_id = ?`)
    .get(params.googleEventId) as { id: string } | undefined

  if (existing) {
    database
      .prepare(
        `
        UPDATE tasks
        SET title = ?, duration_min = ?, due_date = ?, scheduled_start = ?, scheduled_end = ?, updated_at = ?
        WHERE id = ?
      `
      )
      .run(
        params.title,
        Math.max(15, params.durationMin),
        params.dueDate,
        params.startIso,
        params.endIso,
        nowIso,
        existing.id
      )
    return
  }

  const id = randomUUID()
  database
    .prepare(
      `
      INSERT INTO tasks (
        id, title, status, category, tag, duration_min,
        due_date, scheduled_start, scheduled_end, subtasks,
        google_event_id, is_external_gcal, created_at, updated_at
      ) VALUES (?, ?, 'todo', 'mint', 'gcal', ?, ?, ?, ?, '[]', ?, 1, ?, ?)
    `
    )
    .run(
      id,
      params.title,
      Math.max(15, params.durationMin),
      params.dueDate,
      params.startIso,
      params.endIso,
      params.googleEventId,
      nowIso,
      nowIso
    )
}

export function applyRemoteGCalUpdateToTask(
  taskId: string,
  params: {
    title: string
    startIso: string
    endIso: string
    durationMin: number
    dueDate: string
    googleEventId: string
  }
): void {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET title = ?, duration_min = ?, due_date = ?, end_date = NULL, scheduled_start = ?, scheduled_end = ?, google_event_id = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(
      params.title,
      Math.max(15, params.durationMin),
      params.dueDate,
      params.startIso,
      params.endIso,
      params.googleEventId,
      nowIso,
      taskId
    )
}

export function applyRemoteGCalAllDayUpdateToTask(
  taskId: string,
  params: {
    title: string
    dueDate: string
    endDate: string | null
    googleEventId: string
  }
): void {
  const nowIso = new Date().toISOString()
  const normalizedEnd = params.endDate && params.endDate > params.dueDate ? params.endDate : null
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET title = ?, due_date = ?, end_date = ?, scheduled_start = NULL, scheduled_end = NULL, google_event_id = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(params.title, params.dueDate, normalizedEnd, params.googleEventId, nowIso, taskId)
}

export function unscheduleTaskFromRemoteDelete(taskId: string): void {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET scheduled_start = NULL, scheduled_end = NULL, end_date = NULL, google_event_id = NULL, updated_at = ?
      WHERE id = ?
    `
    )
    .run(nowIso, taskId)
}

export function deleteExternalGCalEvent(googleEventId: string): number {
  const escaped = googleEventId.replace(/[\\%_]/g, (ch) => `\\${ch}`)
  const result = getDb()
    .prepare(
      `
      DELETE FROM tasks
      WHERE is_external_gcal = 1
        AND (google_event_id = ? OR google_event_id LIKE ? ESCAPE '\\')
    `
    )
    .run(googleEventId, `${escaped}\\_%`)
  return result.changes
}

export function clearAllExternalGCalEvents(): number {
  const result = getDb().prepare(`DELETE FROM tasks WHERE is_external_gcal = 1`).run()
  return result.changes
}

export function pruneStaleExternalGCalEvents(activeGoogleIds: Set<string>): number {
  const database = getDb()
  const rows = database
    .prepare(`SELECT id, google_event_id FROM tasks WHERE is_external_gcal = 1`)
    .all() as Array<{ id: string; google_event_id: string | null }>

  let removed = 0
  const deleteStmt = database.prepare(`DELETE FROM tasks WHERE id = ?`)
  for (const row of rows) {
    if (!row.google_event_id || !activeGoogleIds.has(row.google_event_id)) {
      deleteStmt.run(row.id)
      removed += 1
    }
  }
  return removed
}

export function listScheduledUnsyncedLocalTasks(): Task[] {
  const rows = getDb()
    .prepare(
      `
      SELECT * FROM tasks
      WHERE is_external_gcal = 0
        AND google_event_id IS NULL
        AND (
          (scheduled_start IS NOT NULL AND scheduled_end IS NOT NULL)
          OR (due_date IS NOT NULL AND end_date IS NOT NULL AND end_date > due_date)
        )
    `
    )
    .all() as TaskRow[]
  return rows.map(rowToTask)
}

export function enqueueGCalOutbox(input: {
  taskId: string | null
  action: 'upsert' | 'delete'
  googleEventId: string | null
}): void {
  const database = getDb()
  // Deduplicate existing queued mutations for the same task or event
  if (input.taskId) {
    database.prepare(`DELETE FROM gcal_outbox WHERE task_id = ?`).run(input.taskId)
  } else if (input.googleEventId) {
    database.prepare(`DELETE FROM gcal_outbox WHERE google_event_id = ?`).run(input.googleEventId)
  }

  database
    .prepare(
      `
      INSERT INTO gcal_outbox (id, task_id, action, google_event_id, created_at)
      VALUES (?, ?, ?, ?, ?)
    `
    )
    .run(randomUUID(), input.taskId, input.action, input.googleEventId, new Date().toISOString())
}

export function listGCalOutbox(): GCalOutboxRow[] {
  return getDb()
    .prepare(`SELECT * FROM gcal_outbox ORDER BY created_at ASC`)
    .all() as GCalOutboxRow[]
}

export function deleteGCalOutboxItem(id: string): void {
  getDb().prepare(`DELETE FROM gcal_outbox WHERE id = ?`).run(id)
}

export function countGCalOutbox(): number {
  const row = getDb().prepare(`SELECT COUNT(*) as cnt FROM gcal_outbox`).get() as { cnt: number }
  return row?.cnt ?? 0
}

export function clearGCalOutbox(): void {
  getDb().prepare(`DELETE FROM gcal_outbox`).run()
}

// ============================================================================
// Routines (Recurring Tasks) & 14-Day Auto-Materialization
// ============================================================================

const ROUTINE_HORIZON_DAYS = 14

function buildScheduledRangeFromDateAndTime(
  dateKey: string,
  time24: string | null,
  durationMin: number
): { scheduled_start: string | null; scheduled_end: string | null } {
  if (!time24) {
    return { scheduled_start: null, scheduled_end: null }
  }
  const [hh, mm] = time24.split(':').map(Number)
  if (Number.isNaN(hh) || Number.isNaN(mm)) {
    return { scheduled_start: null, scheduled_end: null }
  }
  const [y, m, d] = dateKey.split('-').map(Number)
  const start = new Date(y, m - 1, d, hh, mm, 0, 0)
  const end = new Date(start.getTime() + Math.max(15, durationMin) * 60_000)
  return {
    scheduled_start: start.toISOString(),
    scheduled_end: end.toISOString()
  }
}

export interface MaterializeResult {
  created: Task[]
  deleted: Task[]
  updated: Task[]
}

export function listRoutines(): Routine[] {
  const rows = getDb()
    .prepare(`SELECT * FROM routines ORDER BY active DESC, created_at ASC`)
    .all() as RoutineRow[]
  return rows.map(rowToRoutine)
}

export function getRoutineById(id: string): Routine | null {
  const row = getDb().prepare(`SELECT * FROM routines WHERE id = ?`).get(id) as
    RoutineRow | undefined
  return row ? rowToRoutine(row) : null
}

export function materializeRoutines(horizonDays = ROUTINE_HORIZON_DAYS): MaterializeResult {
  const database = getDb()
  const todayKey = formatLocalDate(new Date())
  const nowIso = new Date().toISOString()
  const created: Task[] = []
  const deleted: Task[] = []

  // 1. Auto-skip missed uncompleted routine tasks strictly before today
  const missedRows = database
    .prepare(
      `
      SELECT * FROM tasks
      WHERE routine_id IS NOT NULL
        AND status = 'todo'
        AND (
          (occurrence_date IS NOT NULL AND occurrence_date < ?)
          OR (occurrence_date IS NULL AND due_date IS NOT NULL AND due_date < ?)
        )
    `
    )
    .all(todayKey, todayKey) as TaskRow[]

  for (const row of missedRows) {
    deleted.push(rowToTask(row))
    database.prepare(`DELETE FROM tasks WHERE id = ?`).run(row.id)
  }

  // Clean up old skip entries before today
  database.prepare(`DELETE FROM routine_skips WHERE occurrence_date < ?`).run(todayKey)

  // 2. Materialize active routines for today .. today + (horizonDays - 1)
  const routines = listRoutines().filter((r) => r.active)
  const skipStmt = database.prepare(
    `SELECT 1 FROM routine_skips WHERE routine_id = ? AND occurrence_date = ?`
  )
  const existingStmt = database.prepare(
    `SELECT id FROM tasks WHERE routine_id = ? AND occurrence_date = ?`
  )
  const insertStmt = database.prepare(`
    INSERT INTO tasks (
      id, title, status, category, tag, duration_min,
      due_date, scheduled_start, scheduled_end, subtasks,
      google_event_id, is_external_gcal, routine_id, occurrence_date,
      created_at, updated_at
    ) VALUES (?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?, ?)
  `)

  for (const routine of routines) {
    for (let offset = 0; offset < horizonDays; offset += 1) {
      const occDate = addDaysToDateKey(todayKey, offset)
      if (!doesRoutineMatchDate(routine, occDate)) continue
      if (skipStmt.get(routine.id, occDate)) continue
      if (existingStmt.get(routine.id, occDate)) continue

      const id = randomUUID()
      const range = buildScheduledRangeFromDateAndTime(
        occDate,
        routine.default_start_time,
        routine.duration_min
      )
      const freshSubtasks: Subtask[] = routine.subtasks
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title) => ({ id: randomUUID(), title, done: false }))

      insertStmt.run(
        id,
        routine.title,
        routine.category,
        routine.tag,
        routine.duration_min,
        occDate,
        range.scheduled_start,
        range.scheduled_end,
        JSON.stringify(freshSubtasks),
        routine.id,
        occDate,
        nowIso,
        nowIso
      )

      const row = database.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as TaskRow
      created.push(rowToTask(row))
    }
  }

  return { created, deleted, updated: [] }
}

export function createRoutine(input: CreateRoutineInput): {
  routine: Routine
  changes: MaterializeResult
} {
  const database = getDb()
  const id = randomUUID()
  const nowIso = new Date().toISOString()
  const todayKey = formatLocalDate(new Date())
  const startDate = input.start_date || todayKey
  const category = input.category ?? 'mint'
  const durationMin = Math.max(15, input.duration_min ?? 30)
  const interval = Math.max(1, Math.floor(input.interval ?? 1))
  const subtasks = (input.subtasks ?? []).map((s) => s.trim()).filter(Boolean)
  const weekdays = input.weekdays ?? []
  const monthDay = input.month_day ?? null
  const active = input.active !== false ? 1 : 0

  database
    .prepare(
      `
      INSERT INTO routines (
        id, title, category, tag, duration_min, default_start_time,
        subtasks, recurrence_type, interval, weekdays, month_day,
        start_date, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      input.title.trim(),
      category,
      input.tag ?? null,
      durationMin,
      input.default_start_time ?? null,
      JSON.stringify(subtasks),
      input.recurrence_type,
      interval,
      JSON.stringify(weekdays),
      monthDay,
      startDate,
      active,
      nowIso,
      nowIso
    )

  // If promoting an existing task into a routine, link that task as its occurrence
  if (input.link_task_id) {
    const existingTask = getTaskById(input.link_task_id)
    if (existingTask && !existingTask.is_external_gcal) {
      const occDate = existingTask.due_date ?? todayKey
      database
        .prepare(
          `
          UPDATE tasks
          SET routine_id = ?, occurrence_date = ?, due_date = COALESCE(due_date, ?), updated_at = ?
          WHERE id = ?
        `
        )
        .run(id, occDate, occDate, nowIso, existingTask.id)
    }
  }

  const routine = getRoutineById(id)!
  const changes = materializeRoutines()
  return { routine, changes }
}

export function updateRoutine(input: UpdateRoutineInput): {
  routine: Routine
  changes: MaterializeResult
} {
  const database = getDb()
  const current = getRoutineById(input.id)
  if (!current) {
    throw new Error(`Routine not found: ${input.id}`)
  }

  const nowIso = new Date().toISOString()
  const todayKey = formatLocalDate(new Date())

  const nextTitle = input.title !== undefined ? input.title.trim() || current.title : current.title
  const nextCategory = input.category ?? current.category
  const nextTag = input.tag !== undefined ? input.tag : current.tag
  const nextDuration =
    input.duration_min !== undefined ? Math.max(15, input.duration_min) : current.duration_min
  const nextStartTime =
    input.default_start_time !== undefined ? input.default_start_time : current.default_start_time
  const nextSubtasks =
    input.subtasks !== undefined
      ? input.subtasks.map((s) => s.trim()).filter(Boolean)
      : current.subtasks
  const nextRecType = input.recurrence_type ?? current.recurrence_type
  const nextInterval =
    input.interval !== undefined ? Math.max(1, Math.floor(input.interval)) : current.interval
  const nextWeekdays = input.weekdays !== undefined ? input.weekdays : current.weekdays
  const nextMonthDay = input.month_day !== undefined ? input.month_day : current.month_day
  const nextStartDate = input.start_date ?? current.start_date
  const nextActive = input.active !== undefined ? input.active : current.active

  database
    .prepare(
      `
      UPDATE routines
      SET title = ?, category = ?, tag = ?, duration_min = ?, default_start_time = ?,
          subtasks = ?, recurrence_type = ?, interval = ?, weekdays = ?, month_day = ?,
          start_date = ?, active = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(
      nextTitle,
      nextCategory,
      nextTag,
      nextDuration,
      nextStartTime,
      JSON.stringify(nextSubtasks),
      nextRecType,
      nextInterval,
      JSON.stringify(nextWeekdays),
      nextMonthDay,
      nextStartDate,
      nextActive ? 1 : 0,
      nowIso,
      input.id
    )

  const updatedRoutine = getRoutineById(input.id)!
  const deleted: Task[] = []
  const updated: Task[] = []

  // Sync future uncompleted occurrences (>= today)
  const futureRows = database
    .prepare(
      `
      SELECT * FROM tasks
      WHERE routine_id = ?
        AND status = 'todo'
        AND occurrence_date IS NOT NULL
        AND occurrence_date >= ?
    `
    )
    .all(input.id, todayKey) as TaskRow[]

  if (!updatedRoutine.active) {
    // Paused -> clear future uncompleted instances
    for (const row of futureRows) {
      deleted.push(rowToTask(row))
      database.prepare(`DELETE FROM tasks WHERE id = ?`).run(row.id)
    }
  } else {
    for (const row of futureRows) {
      const task = rowToTask(row)
      const occDate = task.occurrence_date!
      if (!doesRoutineMatchDate(updatedRoutine, occDate)) {
        deleted.push(task)
        database.prepare(`DELETE FROM tasks WHERE id = ?`).run(task.id)
        continue
      }

      const timeChanged = input.default_start_time !== undefined || input.duration_min !== undefined
      const range = timeChanged
        ? buildScheduledRangeFromDateAndTime(
            occDate,
            updatedRoutine.default_start_time,
            updatedRoutine.duration_min
          )
        : { scheduled_start: task.scheduled_start, scheduled_end: task.scheduled_end }

      // Only overwrite subtasks if none have been checked off on this instance
      const hasCheckedSubtask = task.subtasks.some((st) => st.done)
      const syncedSubtasks: Subtask[] = hasCheckedSubtask
        ? task.subtasks
        : updatedRoutine.subtasks.map((title) => ({ id: randomUUID(), title, done: false }))

      database
        .prepare(
          `
          UPDATE tasks
          SET title = ?, category = ?, tag = ?, duration_min = ?,
              scheduled_start = ?, scheduled_end = ?, subtasks = ?, updated_at = ?
          WHERE id = ?
        `
        )
        .run(
          updatedRoutine.title,
          updatedRoutine.category,
          updatedRoutine.tag,
          updatedRoutine.duration_min,
          range.scheduled_start,
          range.scheduled_end,
          JSON.stringify(syncedSubtasks),
          nowIso,
          task.id
        )

      const refreshed = database.prepare(`SELECT * FROM tasks WHERE id = ?`).get(task.id) as TaskRow
      updated.push(rowToTask(refreshed))
    }
  }

  // Re-run materializer for newly matching dates (and clear skips if schedule changed)
  const mat = materializeRoutines()
  return {
    routine: updatedRoutine,
    changes: {
      created: mat.created,
      deleted: [...deleted, ...mat.deleted],
      updated
    }
  }
}

export function deleteRoutine(id: string): { ok: boolean; deletedTasks: Task[] } {
  const database = getDb()
  const todayKey = formatLocalDate(new Date())

  const futureRows = database
    .prepare(
      `
      SELECT * FROM tasks
      WHERE routine_id = ?
        AND status = 'todo'
        AND (occurrence_date IS NULL OR occurrence_date >= ?)
    `
    )
    .all(id, todayKey) as TaskRow[]

  const deletedTasks = futureRows.map(rowToTask)
  for (const task of deletedTasks) {
    database.prepare(`DELETE FROM tasks WHERE id = ?`).run(task.id)
  }

  // Detach remaining historical/completed tasks so their history & notes stay intact
  database
    .prepare(`UPDATE tasks SET routine_id = NULL, occurrence_date = NULL WHERE routine_id = ?`)
    .run(id)
  database.prepare(`DELETE FROM routine_skips WHERE routine_id = ?`).run(id)
  const result = database.prepare(`DELETE FROM routines WHERE id = ?`).run(id)
  return { ok: result.changes > 0, deletedTasks }
}

// ============================================================================
// Projects (Things 3 style task containers)
// ============================================================================

export function listProjects(): Project[] {
  const rows = getDb()
    .prepare(
      `
      SELECT * FROM projects
      ORDER BY
        CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC,
        created_at DESC
    `
    )
    .all() as ProjectRow[]
  return rows.map(rowToProject)
}

export function getProjectById(id: string): Project | null {
  const row = getDb().prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as
    ProjectRow | undefined
  return row ? rowToProject(row) : null
}

export function createProject(input: CreateProjectInput): Project {
  const id = randomUUID()
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      INSERT INTO projects (
        id, name, description, color, status, target_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
    `
    )
    .run(
      id,
      input.name.trim(),
      (input.description ?? '').trim(),
      input.color || '#6366F1',
      input.target_date ?? null,
      nowIso,
      nowIso
    )
  return getProjectById(id)!
}

export function updateProject(input: UpdateProjectInput): Project {
  const current = getProjectById(input.id)
  if (!current) {
    throw new Error(`Project not found: ${input.id}`)
  }
  const nowIso = new Date().toISOString()
  const nextName = input.name !== undefined ? input.name.trim() || current.name : current.name
  const nextDescription =
    input.description !== undefined ? input.description.trim() : current.description
  const nextColor = input.color ?? current.color
  const nextStatus = input.status ?? current.status
  const nextTargetDate = input.target_date !== undefined ? input.target_date : current.target_date

  getDb()
    .prepare(
      `
      UPDATE projects
      SET name = ?, description = ?, color = ?, status = ?, target_date = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(nextName, nextDescription, nextColor, nextStatus, nextTargetDate, nowIso, input.id)

  return getProjectById(input.id)!
}

export function deleteProject(id: string): boolean {
  const database = getDb()
  // Detach tasks cleanly so deleting a project never deletes your tasks
  database.prepare(`UPDATE tasks SET project_id = NULL WHERE project_id = ?`).run(id)
  const result = database.prepare(`DELETE FROM projects WHERE id = ?`).run(id)
  return result.changes > 0
}

// ============================================================================
// Habits & Daily Habit Logs
// ============================================================================

export function listHabits(): Habit[] {
  const rows = getDb().prepare(`SELECT * FROM habits ORDER BY created_at ASC`).all() as HabitRow[]
  return rows.map(rowToHabit)
}

export function getHabitById(id: string): Habit | null {
  const row = getDb().prepare(`SELECT * FROM habits WHERE id = ?`).get(id) as HabitRow | undefined
  return row ? rowToHabit(row) : null
}

export function createHabit(input: CreateHabitInput): Habit {
  const id = randomUUID()
  const nowIso = new Date().toISOString()
  const kind: HabitKind = input.kind === 'count' ? 'count' : 'boolean'
  const targetVal =
    kind === 'count' && input.target_value && input.target_value > 0 ? input.target_value : null
  const unit = kind === 'count' ? (input.unit ?? '').trim() : ''

  getDb()
    .prepare(
      `
      INSERT INTO habits (
        id, name, cue, color, kind, target_value, unit, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      input.name.trim(),
      (input.cue ?? '').trim(),
      input.color || '#6366F1',
      kind,
      targetVal,
      unit,
      nowIso,
      nowIso
    )
  return getHabitById(id)!
}

export function updateHabit(input: UpdateHabitInput): Habit {
  const current = getHabitById(input.id)
  if (!current) {
    throw new Error(`Habit not found: ${input.id}`)
  }
  const nowIso = new Date().toISOString()
  const nextName = input.name !== undefined ? input.name.trim() || current.name : current.name
  const nextCue = input.cue !== undefined ? input.cue.trim() : current.cue
  const nextColor = input.color ?? current.color
  const nextKind: HabitKind = input.kind ?? current.kind
  const rawTarget = input.target_value !== undefined ? input.target_value : current.target_value
  const nextTarget = nextKind === 'count' && rawTarget && rawTarget > 0 ? rawTarget : null
  const nextUnit =
    nextKind === 'count' ? (input.unit !== undefined ? input.unit.trim() : current.unit) : ''

  getDb()
    .prepare(
      `
      UPDATE habits
      SET name = ?, cue = ?, color = ?, kind = ?, target_value = ?, unit = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(nextName, nextCue, nextColor, nextKind, nextTarget, nextUnit, nowIso, input.id)

  return getHabitById(input.id)!
}

export function deleteHabit(id: string): boolean {
  const database = getDb()
  database.prepare(`DELETE FROM habit_logs WHERE habit_id = ?`).run(id)
  const result = database.prepare(`DELETE FROM habits WHERE id = ?`).run(id)
  return result.changes > 0
}

export function listHabitLogs(): HabitLog[] {
  const rows = getDb()
    .prepare(`SELECT * FROM habit_logs ORDER BY log_date ASC`)
    .all() as HabitLogRow[]
  return rows.map(rowToHabitLog)
}

export function setHabitLog(habitId: string, logDate: string, value: number): HabitLog | null {
  const database = getDb()
  if (!Number.isFinite(value) || value <= 0) {
    database
      .prepare(`DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?`)
      .run(habitId, logDate)
    return null
  }
  const nowIso = new Date().toISOString()
  database
    .prepare(
      `
      INSERT INTO habit_logs (habit_id, log_date, value, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(habit_id, log_date) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `
    )
    .run(habitId, logDate, value, nowIso)

  const row = database
    .prepare(`SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?`)
    .get(habitId, logDate) as HabitLogRow
  return rowToHabitLog(row)
}
