import Database from 'better-sqlite3'
import { app } from 'electron'
import { randomUUID } from 'crypto'
import { join } from 'path'
import type {
  AppSettings,
  CalendarViewMode,
  ColorPalette,
  CreateTaskInput,
  Note,
  NoteKind,
  Subtask,
  Task,
  TaskCategory,
  TaskStatus,
  ThemeMode,
  UpdateTaskInput,
  UpsertNoteInput
} from '@shared/types'

interface TaskRow {
  id: string
  title: string
  status: string
  category: string | null
  tag: string | null
  duration_min: number
  due_date: string | null
  scheduled_start: string | null
  scheduled_end: string | null
  subtasks: string
  google_event_id: string | null
  is_external_gcal: number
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
    category: (row.category || 'mint') as TaskCategory,
    tag: row.tag,
    duration_min: row.duration_min ?? 30,
    due_date: row.due_date,
    scheduled_start: row.scheduled_start,
    scheduled_end: row.scheduled_end,
    subtasks: safeParseJson<Subtask[]>(row.subtasks, []),
    google_event_id: row.google_event_id,
    is_external_gcal: row.is_external_gcal === 1,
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
  insertSetting.run('color_palette', 'monochrome')
  insertSetting.run('calendar_view', '3day')
  insertSetting.run('gcal_enabled', 'false')
  insertSetting.run('gcal_calendar_id', '')
  insertSetting.run('gcal_sync_token', '')
  insertSetting.run('md_mirror_dir', '')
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
    `Daily Scratchpad — ${todayStr}`,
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
      '- **C** — Focus Quick Add task input',
      '- **Ctrl/Cmd + K** — Open Command Palette',
      '- **Ctrl/Cmd + Shift + T** — Promote selected text in Daily Scratchpad to a task',
      '- **Esc** — Close Detail Drawer or modals',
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
  const category: TaskCategory = input.category ?? 'mint'
  const durationMin = Math.max(15, input.duration_min ?? 30)
  const subtasks = input.subtasks ?? []

  getDb()
    .prepare(
      `
      INSERT INTO tasks (
        id, title, status, category, tag, duration_min,
        due_date, scheduled_start, scheduled_end, subtasks,
        google_event_id, is_external_gcal, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)
    `
    )
    .run(
      id,
      input.title.trim(),
      status,
      category,
      input.tag ?? null,
      durationMin,
      input.due_date ?? null,
      input.scheduled_start ?? null,
      input.scheduled_end ?? null,
      JSON.stringify(subtasks),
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
  const nextCategory = input.category ?? current.category
  const nextTag = input.tag !== undefined ? input.tag : current.tag
  const nextDuration =
    input.duration_min !== undefined ? Math.max(15, input.duration_min) : current.duration_min
  const nextDueDate = input.due_date !== undefined ? input.due_date : current.due_date
  const nextStart =
    input.scheduled_start !== undefined ? input.scheduled_start : current.scheduled_start
  const nextEnd = input.scheduled_end !== undefined ? input.scheduled_end : current.scheduled_end
  const nextSubtasks = input.subtasks !== undefined ? input.subtasks : current.subtasks

  getDb()
    .prepare(
      `
      UPDATE tasks
      SET title = ?, status = ?, category = ?, tag = ?, duration_min = ?,
          due_date = ?, scheduled_start = ?, scheduled_end = ?, subtasks = ?, updated_at = ?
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
      nextStart,
      nextEnd,
      JSON.stringify(nextSubtasks),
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
  const result = getDb().prepare(`DELETE FROM tasks WHERE id = ?`).run(id)
  return result.changes > 0
}

export function rolloverTasks(todayDate: string): Task[] {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET due_date = ?, updated_at = ?
      WHERE status = 'todo' AND due_date IS NOT NULL AND due_date < ?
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
    .run(id, `Daily Scratchpad — ${date}`, date, nowIso, nowIso)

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
    rawPalette === 'paper' ||
    rawPalette === 'coral' ||
    rawPalette === 'emerald' ||
    rawPalette === 'monochrome'
      ? rawPalette
      : 'monochrome'
  const rawView = map.get('calendar_view')
  const calendarView: CalendarViewMode =
    rawView === 'day' || rawView === 'week' || rawView === '3day' ? rawView : '3day'

  return {
    theme,
    color_palette: colorPalette,
    calendar_view: calendarView,
    gcal_calendar_id: map.get('gcal_calendar_id') ?? '',
    gcal_sync_token: map.get('gcal_sync_token') ?? '',
    gcal_enabled: map.get('gcal_enabled') === 'true',
    md_mirror_dir: map.get('md_mirror_dir') ?? ''
  }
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
      SET title = ?, duration_min = ?, due_date = ?, scheduled_start = ?, scheduled_end = ?, google_event_id = ?, updated_at = ?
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

export function unscheduleTaskFromRemoteDelete(taskId: string): void {
  const nowIso = new Date().toISOString()
  getDb()
    .prepare(
      `
      UPDATE tasks
      SET scheduled_start = NULL, scheduled_end = NULL, google_event_id = NULL, updated_at = ?
      WHERE id = ?
    `
    )
    .run(nowIso, taskId)
}

export function deleteExternalGCalEvent(googleEventId: string): void {
  getDb()
    .prepare(`DELETE FROM tasks WHERE google_event_id = ? AND is_external_gcal = 1`)
    .run(googleEventId)
}

export function listScheduledUnsyncedLocalTasks(): Task[] {
  const rows = getDb()
    .prepare(
      `
      SELECT * FROM tasks
      WHERE is_external_gcal = 0
        AND scheduled_start IS NOT NULL
        AND scheduled_end IS NOT NULL
        AND google_event_id IS NULL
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
