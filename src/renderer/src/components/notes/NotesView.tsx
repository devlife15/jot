import { useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckSquare,
  ExternalLink,
  FileText,
  Hash,
  Loader2,
  Pin,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { Note, NoteKind } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import { MarkdownEditor } from './MarkdownEditor'

type NoteFilter = 'all' | NoteKind

const FILTERS: Array<{ id: NoteFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'standalone', label: 'Standalone' },
  { id: 'daily', label: 'Daily' },
  { id: 'task', label: 'Task Notes' }
]

function stripMarkdownPreview(md: string): string {
  return md
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`~>-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function getKindMeta(kind: NoteKind): { label: string; icon: typeof FileText } {
  if (kind === 'daily') return { label: 'Daily', icon: CalendarDays }
  if (kind === 'task') return { label: 'Task Note', icon: CheckSquare }
  return { label: 'Standalone', icon: FileText }
}

export function NotesView(): React.JSX.Element {
  const notes = useJotStore((s) => s.notes)
  const selectedNoteId = useJotStore((s) => s.selectedNoteId)
  const selectNote = useJotStore((s) => s.selectNote)
  const upsertNote = useJotStore((s) => s.upsertNote)
  const createStandaloneNote = useJotStore((s) => s.createStandaloneNote)
  const deleteNote = useJotStore((s) => s.deleteNote)
  const setActiveNav = useJotStore((s) => s.setActiveNav)
  const selectTask = useJotStore((s) => s.selectTask)

  const [searchQuery, setSearchQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<NoteFilter>('all')
  const [tagFilter, setTagFilter] = useState<string | null>(null)

  // Collect all unique tags across notes
  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const n of notes) {
      for (const t of n.tags) {
        set.add(t)
      }
    }
    return Array.from(set).sort()
  }, [notes])

  // Filtered and pinned-first sorted list
  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return notes
      .filter((n) => {
        if (kindFilter !== 'all' && n.kind !== kindFilter) return false
        if (tagFilter && !n.tags.includes(tagFilter)) return false
        if (!q) return true
        return (
          n.title.toLowerCase().includes(q) ||
          n.content_md.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1
        return b.updated_at.localeCompare(a.updated_at)
      })
  }, [notes, kindFilter, tagFilter, searchQuery])

  const activeNote: Note | null =
    notes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0] ?? null

  return (
    <div className="flex-1 flex h-full min-w-0 overflow-hidden">
      {/* Left Pane: Search, Filters, Flat List */}
      <aside
        className="w-[316px] shrink-0 flex flex-col h-full overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border-strong)'
        }}
      >
        <div className="px-4 pt-5 pb-3 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <h1
              className="font-display font-extrabold text-[26px] tracking-[-0.03em]"
              style={{ color: 'var(--text-primary)' }}
            >
              Notes
            </h1>
            <button
              type="button"
              onClick={() => void createStandaloneNote()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              <Plus size={14} />
              New Note
            </button>
          </div>

          {/* Search */}
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-strong)'
            }}
          >
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search all notes..."
              className="flex-1 bg-transparent text-[13px] outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text-primary)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Kind Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const active = kindFilter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-coral)' : 'var(--text-secondary)'
                  }}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          {/* Tag Filter Chips */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {allTags.map((tag) => {
                const active = tagFilter === tag
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(active ? null : tag)}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent-coral-fg)' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    #{tag}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Notes List */}
        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {filteredNotes.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No matching notes found.
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = activeNote?.id === note.id
              const meta = getKindMeta(note.kind)
              const KindIcon = meta.icon
              const preview = stripMarkdownPreview(note.content_md)

              return (
                <div
                  key={note.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectNote(note.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      selectNote(note.id)
                    }
                  }}
                  className="group relative w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent'
                  }}
                >
                  {isSelected && (
                    <span
                      className="absolute right-0 top-2.5 bottom-2.5 w-[2px] rounded-l-full"
                      style={{ backgroundColor: 'var(--accent-coral)' }}
                    />
                  )}
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="text-[13.5px] font-semibold truncate flex-1 min-w-0"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {note.title || 'Untitled Note'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {note.is_pinned && <Pin size={12} style={{ color: 'var(--accent-coral)' }} />}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          void deleteNote(note.id)
                        }}
                        title="Delete note"
                        className="p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {preview || 'Empty note...'}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <KindIcon size={10} />
                      {meta.label}
                    </span>
                    <span
                      className="text-[10.5px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {note.daily_date ??
                        new Date(note.updated_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric'
                        })}
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </aside>

      {/* Right Pane: Distraction-Free Editor */}
      <main
        className="flex-1 flex flex-col h-full min-w-0 overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        {activeNote ? (
          <NoteEditorPane
            key={activeNote.id}
            note={activeNote}
            onUpsert={upsertNote}
            onDelete={deleteNote}
            onOpenTask={(taskId) => {
              setActiveNav('today')
              selectTask(taskId)
            }}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Select a note or create a new one
            </p>
            <button
              type="button"
              onClick={() => void createStandaloneNote()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              <Plus size={14} />
              Create Note
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

interface NoteEditorPaneProps {
  note: Note
  onUpsert: ReturnType<typeof useJotStore.getState>['upsertNote']
  onDelete: ReturnType<typeof useJotStore.getState>['deleteNote']
  onOpenTask: (taskId: string) => void
}

function NoteEditorPane({
  note,
  onUpsert,
  onDelete,
  onOpenTask
}: NoteEditorPaneProps): React.JSX.Element {
  const [titleDraft, setTitleDraft] = useState(note.title)
  const [tagInput, setTagInput] = useState('')
  const [isDirty, setIsDirty] = useState(false)

  const handleSaveContent = (markdown: string): void => {
    void onUpsert({
      id: note.id,
      kind: note.kind,
      title: titleDraft || note.title,
      content_md: markdown,
      daily_date: note.daily_date,
      task_id: note.task_id,
      tags: note.tags,
      is_pinned: note.is_pinned
    })
  }

  const commitTitle = (): void => {
    const nextTitle = titleDraft.trim() || 'Untitled Note'
    if (nextTitle !== note.title) {
      void onUpsert({
        id: note.id,
        kind: note.kind,
        title: nextTitle,
        content_md: note.content_md,
        daily_date: note.daily_date,
        task_id: note.task_id,
        tags: note.tags,
        is_pinned: note.is_pinned
      })
    }
  }

  const togglePin = (): void => {
    void onUpsert({
      id: note.id,
      kind: note.kind,
      title: note.title,
      content_md: note.content_md,
      daily_date: note.daily_date,
      task_id: note.task_id,
      tags: note.tags,
      is_pinned: !note.is_pinned
    })
  }

  const handleAddTag = (e: React.FormEvent): void => {
    e.preventDefault()
    const tag = tagInput.trim().toLowerCase().replace(/^#/, '')
    if (!tag || note.tags.includes(tag)) {
      setTagInput('')
      return
    }
    void onUpsert({
      id: note.id,
      kind: note.kind,
      title: note.title,
      content_md: note.content_md,
      daily_date: note.daily_date,
      task_id: note.task_id,
      tags: [...note.tags, tag],
      is_pinned: note.is_pinned
    })
    setTagInput('')
  }

  const removeTag = (tagToRemove: string): void => {
    void onUpsert({
      id: note.id,
      kind: note.kind,
      title: note.title,
      content_md: note.content_md,
      daily_date: note.daily_date,
      task_id: note.task_id,
      tags: note.tags.filter((t) => t !== tagToRemove),
      is_pinned: note.is_pinned
    })
  }

  return (
    <>
      {/* Top Editor Toolbar */}
      <header
        className="flex items-center justify-between px-7 h-[54px] shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            {getKindMeta(note.kind).label}
          </span>
          {note.kind === 'task' && note.task_id && (
            <button
              type="button"
              onClick={() => onOpenTask(note.task_id as string)}
              className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--accent-coral)' }}
            >
              Open Task
              <ExternalLink size={11} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            title="Saving"
            className={`inline-flex items-center mr-1 transition-opacity duration-200 ${
              isDirty ? 'opacity-100' : 'opacity-0'
            }`}
            style={{ color: 'var(--text-muted)' }}
            aria-hidden={!isDirty}
          >
            <Loader2 size={14} className={isDirty ? 'animate-spin' : ''} />
          </span>
          <button
            type="button"
            onClick={togglePin}
            title={note.is_pinned ? 'Unpin note' : 'Pin note'}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              color: note.is_pinned ? 'var(--accent-coral)' : 'var(--text-secondary)',
              backgroundColor: note.is_pinned ? 'var(--accent-coral-soft)' : 'transparent'
            }}
          >
            <Pin size={15} />
          </button>
          <button
            type="button"
            onClick={() => void onDelete(note.id)}
            title="Delete note"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      {/* Editor Body */}
      <div className="flex-1 overflow-y-auto px-8 py-8">
        <div className="max-w-[740px] mx-auto space-y-5">
          {/* Note Title */}
          <input
            type="text"
            value={titleDraft}
            readOnly={note.kind !== 'standalone'}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            placeholder="Untitled Note"
            className="w-full bg-transparent font-display font-extrabold text-[28px] tracking-[-0.03em] leading-tight outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />

          {/* Tags Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            {note.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                #{tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="cursor-pointer hover:text-[var(--accent-coral)]"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
              <Hash size={11} style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="add tag"
                className="w-20 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                style={{ color: 'var(--text-secondary)' }}
              />
            </form>
          </div>

          <div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

          {/* TipTap Markdown Editor */}
          <div className="min-h-[420px]">
            <MarkdownEditor
              noteKey={`notes-tab-${note.id}`}
              initialMarkdown={note.content_md}
              placeholder="Start writing in Markdown... (# heading, - list, [ ] checklist, ``` code)"
              onSave={handleSaveContent}
              onDirtyChange={setIsDirty}
            />
          </div>
        </div>
      </div>
    </>
  )
}
