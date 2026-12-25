import { useState } from 'react'
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatHumanDate } from '@renderer/utils/dateUtils'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import { MarkdownEditor } from './MarkdownEditor'

export function DailyScratchpad(): React.JSX.Element {
  const anchorDate = useJotStore((s) => s.anchorDate)
  const activeNav = useJotStore((s) => s.activeNav)
  const scratchpadOpen = useJotStore((s) => s.scratchpadOpen)
  const toggleScratchpad = useJotStore((s) => s.toggleScratchpad)
  const notes = useJotStore((s) => s.notes)
  const upsertNote = useJotStore((s) => s.upsertNote)
  const deleteNote = useJotStore((s) => s.deleteNote)
  const createTask = useJotStore((s) => s.createTask)
  const showToast = useJotStore((s) => s.showToast)

  const [isDirty, setIsDirty] = useState(false)

  const dailyNote = notes.find((n) => n.kind === 'daily' && n.daily_date === anchorDate)

  const handleSave = (markdown: string): void => {
    if (!markdown.trim()) {
      if (dailyNote) {
        void deleteNote(dailyNote.id)
      }
      return
    }
    void upsertNote({
      id: dailyNote?.id,
      kind: 'daily',
      title: `Daily Scratchpad - ${anchorDate}`,
      daily_date: anchorDate,
      content_md: markdown,
      tags: dailyNote?.tags ?? ['daily']
    })
  }

  const handlePromoteToTask = (selectedText: string): void => {
    const parsed = parseQuickTaskInput(selectedText)
    void createTask({
      title: parsed.title,
      duration_min: parsed.duration_min,
      tag: parsed.tag,
      category: parsed.category,
      due_date: activeNav === 'inbox' ? null : anchorDate
    })
    showToast(`Promoted to task: "${parsed.title}"`)
  }

  return (
    <section
      className="flex flex-col shrink-0 transition-all"
      style={{
        height: scratchpadOpen ? 235 : 42,
        borderTop: '1px solid var(--border-strong)',
        backgroundColor: 'var(--bg-sidebar)'
      }}
    >
      {/* Header Bar */}
      <button
        type="button"
        onClick={toggleScratchpad}
        className="flex items-center justify-between px-4 h-[42px] shrink-0 w-full text-left cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <h3
            className="font-display font-bold text-[15px] tracking-[-0.02em] truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            Daily Scratchpad
          </h3>
          <span
            className="text-[11px] font-medium px-1.5 py-0.5 rounded-md tabular-nums shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            {formatHumanDate(anchorDate)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {scratchpadOpen && (
            <span
              title="Saving"
              className={`inline-flex items-center transition-opacity duration-200 ${
                isDirty ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ color: 'var(--text-muted)' }}
              aria-hidden={!isDirty}
            >
              <Loader2 size={13} className={isDirty ? 'animate-spin' : ''} />
            </span>
          )}
          <span style={{ color: 'var(--text-secondary)' }}>
            {scratchpadOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </span>
        </div>
      </button>

      {/* Body Editor */}
      {scratchpadOpen && (
        <div className="flex-1 flex flex-col min-h-0 px-4 pb-3">
          <div className="flex-1 overflow-y-auto pr-1">
            <MarkdownEditor
              noteKey={`daily-${anchorDate}`}
              initialMarkdown={dailyNote?.content_md ?? ''}
              placeholder="Jot meeting notes, brain dumps, or bullets..."
              compact
              onSave={handleSave}
              onPromoteToTask={handlePromoteToTask}
              onDirtyChange={setIsDirty}
            />
          </div>
        </div>
      )}
    </section>
  )
}
