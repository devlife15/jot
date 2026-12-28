import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { Note, Task } from '@shared/types'
import { findTaskNote, getAllSettings, getTaskById, listNotes, listTasks } from './db'

function slugify(value: string, fallback: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return slug || fallback
}

function escapeYaml(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function getMirrorRoot(): string | null {
  const dir = getAllSettings().md_mirror_dir.trim()
  if (!dir) return null
  return dir
}

function ensureSubdir(root: string, sub: 'daily' | 'notes' | 'tasks'): string {
  const target = join(root, sub)
  if (!existsSync(target)) {
    mkdirSync(target, { recursive: true })
  }
  return target
}

function removeFilesByIdSuffix(dir: string, shortId: string): void {
  if (!existsSync(dir)) return
  const suffix = `-${shortId}.md`
  for (const name of readdirSync(dir)) {
    if (name.endsWith(suffix)) {
      try {
        unlinkSync(join(dir, name))
      } catch {
        // ignore removal failures
      }
    }
  }
}

function renderTaskMarkdown(task: Task, attachedNote: Note | null): string {
  const frontmatter = [
    '---',
    `id: ${escapeYaml(task.id)}`,
    `title: ${escapeYaml(task.title)}`,
    `status: ${task.status}`,
    task.category ? `category: ${task.category}` : null,
    task.tag ? `tag: ${escapeYaml(task.tag)}` : null,
    task.duration_min ? `duration_min: ${task.duration_min}` : null,
    task.due_date ? `due_date: ${task.due_date}` : null,
    task.end_date ? `end_date: ${task.end_date}` : null,
    task.scheduled_start ? `scheduled_start: ${escapeYaml(task.scheduled_start)}` : null,
    task.scheduled_end ? `scheduled_end: ${escapeYaml(task.scheduled_end)}` : null,
    `updated_at: ${escapeYaml(task.updated_at)}`,
    '---',
    ''
  ]
    .filter((line): line is string => line !== null)
    .join('\n')

  const parts: string[] = [`# ${task.title}`, '']

  if (task.subtasks.length > 0) {
    parts.push('## Subtasks', '')
    for (const st of task.subtasks) {
      parts.push(`- [${st.done ? 'x' : ' '}] ${st.title}`)
    }
    parts.push('')
  }

  if (attachedNote?.content_md.trim()) {
    parts.push('## Notes', '', attachedNote.content_md.trim(), '')
  }

  return `${frontmatter}${parts.join('\n')}`
}

function renderNoteMarkdown(note: Note): string {
  const tagsYaml = note.tags.length > 0 ? `[${note.tags.map(escapeYaml).join(', ')}]` : '[]'
  const frontmatter = [
    '---',
    `id: ${escapeYaml(note.id)}`,
    `kind: ${note.kind}`,
    `title: ${escapeYaml(note.title)}`,
    note.daily_date ? `daily_date: ${note.daily_date}` : null,
    `tags: ${tagsYaml}`,
    `pinned: ${note.is_pinned ? 'true' : 'false'}`,
    `updated_at: ${escapeYaml(note.updated_at)}`,
    '---',
    ''
  ]
    .filter((line): line is string => line !== null)
    .join('\n')

  return `${frontmatter}${note.content_md ?? ''}\n`
}

export function mirrorTask(task: Task): void {
  if (task.is_external_gcal) return
  const root = getMirrorRoot()
  if (!root) return

  try {
    const tasksDir = ensureSubdir(root, 'tasks')
    const shortId = task.id.slice(0, 8)
    removeFilesByIdSuffix(tasksDir, shortId)
    const filename = `${slugify(task.title, 'task')}-${shortId}.md`
    const attachedNote = findTaskNote(task.id)
    writeFileSync(join(tasksDir, filename), renderTaskMarkdown(task, attachedNote), 'utf-8')
  } catch (err) {
    console.error('[mdMirror] Failed to mirror task:', err)
  }
}

export function removeMirroredTask(taskId: string): void {
  const root = getMirrorRoot()
  if (!root) return
  try {
    removeFilesByIdSuffix(join(root, 'tasks'), taskId.slice(0, 8))
  } catch {
    // ignore
  }
}

export function mirrorNote(note: Note): void {
  const root = getMirrorRoot()
  if (!root) return

  try {
    if (note.kind === 'task' && note.task_id) {
      const parentTask = getTaskById(note.task_id)
      if (parentTask) mirrorTask(parentTask)
      return
    }

    if (note.kind === 'daily' && note.daily_date) {
      const dailyDir = ensureSubdir(root, 'daily')
      writeFileSync(join(dailyDir, `${note.daily_date}.md`), renderNoteMarkdown(note), 'utf-8')
      return
    }

    if (note.kind === 'standalone') {
      const notesDir = ensureSubdir(root, 'notes')
      const shortId = note.id.slice(0, 8)
      removeFilesByIdSuffix(notesDir, shortId)
      const filename = `${slugify(note.title, 'note')}-${shortId}.md`
      writeFileSync(join(notesDir, filename), renderNoteMarkdown(note), 'utf-8')
    }
  } catch (err) {
    console.error('[mdMirror] Failed to mirror note:', err)
  }
}

export function removeMirroredNote(note: Note): void {
  const root = getMirrorRoot()
  if (!root) return

  try {
    if (note.kind === 'daily' && note.daily_date) {
      const file = join(root, 'daily', `${note.daily_date}.md`)
      if (existsSync(file)) unlinkSync(file)
    } else if (note.kind === 'standalone') {
      removeFilesByIdSuffix(join(root, 'notes'), note.id.slice(0, 8))
    }
  } catch {
    // ignore
  }
}

export function syncAllToMirrorDir(): { ok: boolean; count: number; error?: string } {
  const root = getMirrorRoot()
  if (!root) {
    return { ok: false, count: 0, error: 'No mirror folder configured.' }
  }

  try {
    let count = 0
    const allTasks = listTasks().filter((t) => !t.is_external_gcal)
    for (const task of allTasks) {
      mirrorTask(task)
      count += 1
    }

    const allNotes = listNotes().filter((n) => n.kind !== 'task')
    for (const note of allNotes) {
      mirrorNote(note)
      count += 1
    }

    return { ok: true, count }
  } catch (err) {
    return {
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : 'Failed to write Markdown files.'
    }
  }
}
