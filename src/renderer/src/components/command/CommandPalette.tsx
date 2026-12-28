import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  Columns3,
  FileText,
  Flame,
  FolderKanban,
  History,
  Moon,
  Palette,
  PanelLeft,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Sun,
  Timer
} from 'lucide-react'
import { CATEGORY_META } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatTimeShort } from '@renderer/utils/dateUtils'

interface PaletteItem {
  id: string
  group: 'Actions' | 'Tasks' | 'Notes'
  title: string
  subtitle?: string
  colorDot?: string
  icon: typeof Search
  run: () => void
}

function fuzzyMatch(query: string, target: string): boolean {
  if (!query) return true
  const q = query.toLowerCase().trim()
  const t = target.toLowerCase()
  if (t.includes(q)) return true
  const tokens = q.split(/\s+/).filter(Boolean)
  return tokens.every((tok) => t.includes(tok))
}

export function CommandPalette(): React.JSX.Element | null {
  const open = useJotStore((s) => s.commandPaletteOpen)
  if (!open) return null
  return <CommandPaletteDialog />
}

function CommandPaletteDialog(): React.JSX.Element {
  const setOpen = useJotStore((s) => s.setCommandPaletteOpen)
  const tasks = useJotStore((s) => s.tasks)
  const notes = useJotStore((s) => s.notes)
  const theme = useJotStore((s) => s.settings.theme)

  const setActiveNav = useJotStore((s) => s.setActiveNav)
  const selectTask = useJotStore((s) => s.selectTask)
  const selectNote = useJotStore((s) => s.selectNote)
  const jumpToToday = useJotStore((s) => s.jumpToToday)
  const setCalendarView = useJotStore((s) => s.setCalendarView)
  const toggleTheme = useJotStore((s) => s.toggleTheme)
  const setColorPalette = useJotStore((s) => s.setColorPalette)
  const toggleSidebar = useJotStore((s) => s.toggleSidebar)
  const setSettingsOpen = useJotStore((s) => s.setSettingsOpen)
  const setFocusPopoverOpen = useJotStore((s) => s.setFocusPopoverOpen)
  const createStandaloneNote = useJotStore((s) => s.createStandaloneNote)
  const requestQuickAddFocus = useJotStore((s) => s.requestQuickAddFocus)
  const syncGCalNow = useJotStore((s) => s.syncGCalNow)
  const gcalEnabled = useJotStore((s) => s.settings.gcal_enabled)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const items = useMemo<PaletteItem[]>(() => {
    const close = (): void => setOpen(false)

    const actions: PaletteItem[] = [
      {
        id: 'act-new-task',
        group: 'Actions',
        title: 'Quick Add Task',
        subtitle: 'Focus quick-add input (C)',
        icon: Plus,
        run: () => {
          close()
          setActiveNav('today')
          requestQuickAddFocus()
        }
      },
      {
        id: 'act-new-note',
        group: 'Actions',
        title: 'Create Standalone Note',
        subtitle: 'Open a blank Markdown note',
        icon: FileText,
        run: () => {
          close()
          void createStandaloneNote()
        }
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle appearance theme',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          close()
          void toggleTheme()
        }
      },
      {
        id: 'act-palette-indigo',
        group: 'Actions',
        title: 'Theme: Electric Indigo',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('indigo')
        }
      },
      {
        id: 'act-palette-emerald',
        group: 'Actions',
        title: 'Theme: Emerald Studio',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('emerald')
        }
      },
      {
        id: 'act-palette-cobalt',
        group: 'Actions',
        title: 'Theme: Cobalt Blue',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('cobalt')
        }
      },
      {
        id: 'act-palette-teal',
        group: 'Actions',
        title: 'Theme: Deep Teal',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('teal')
        }
      },
      {
        id: 'act-palette-violet',
        group: 'Actions',
        title: 'Theme: Royal Violet',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('violet')
        }
      },
      {
        id: 'act-palette-rose',
        group: 'Actions',
        title: 'Theme: Ruby Rose',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('rose')
        }
      },
      {
        id: 'act-palette-copper',
        group: 'Actions',
        title: 'Theme: Burnt Copper',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('copper')
        }
      },
      {
        id: 'act-palette-coral',
        group: 'Actions',
        title: 'Theme: Superlist Coral',
        icon: Palette,
        run: () => {
          close()
          void setColorPalette('coral')
        }
      },
      {
        id: 'act-today',
        group: 'Actions',
        title: 'Jump to Today',
        subtitle: 'Center calendar & tasks on today',
        icon: CalendarDays,
        run: () => {
          close()
          setActiveNav('today')
          jumpToToday()
        }
      },
      {
        id: 'act-overdue',
        group: 'Actions',
        title: 'Open Overdue Tasks',
        subtitle: 'Unchecked tasks from before today',
        icon: History,
        run: () => {
          close()
          setActiveNav('overdue')
        }
      },
      {
        id: 'act-planner',
        group: 'Actions',
        title: 'Open Weekly Planning Board',
        subtitle: 'Drag & balance tasks across Mon–Sun',
        icon: Columns3,
        run: () => {
          close()
          setActiveNav('planner')
        }
      },
      {
        id: 'act-projects',
        group: 'Actions',
        title: 'Open Projects',
        subtitle: 'Simple project checklists & progress rings',
        icon: FolderKanban,
        run: () => {
          close()
          setActiveNav('projects')
        }
      },
      {
        id: 'act-routines',
        group: 'Actions',
        title: 'Open Routines (Recurring Tasks)',
        subtitle: 'Manage daily, weekly & monthly repeating schedules',
        icon: Repeat,
        run: () => {
          close()
          setActiveNav('routines')
        }
      },
      {
        id: 'act-habits',
        group: 'Actions',
        title: 'Open Habits Tracker',
        subtitle: 'Year heatmap, monthly scribble calendar & weekly check-ins',
        icon: Flame,
        run: () => {
          close()
          setActiveNav('habits')
        }
      },
      {
        id: 'act-deskpad',
        group: 'Actions',
        title: 'Open Deskpad Calendar (Month / Year)',
        subtitle: 'Full monthly & yearly overview',
        icon: Calendar,
        run: () => {
          close()
          setActiveNav('calendar')
        }
      },
      {
        id: 'act-view-day',
        group: 'Actions',
        title: 'Calendar: Day View',
        icon: Calendar,
        run: () => {
          close()
          setActiveNav('today')
          void setCalendarView('day')
        }
      },
      {
        id: 'act-view-3day',
        group: 'Actions',
        title: 'Calendar: 3-Day View',
        icon: Calendar,
        run: () => {
          close()
          setActiveNav('today')
          void setCalendarView('3day')
        }
      },
      {
        id: 'act-view-week',
        group: 'Actions',
        title: 'Calendar: Week View',
        icon: Calendar,
        run: () => {
          close()
          setActiveNav('today')
          void setCalendarView('week')
        }
      },
      {
        id: 'act-sidebar',
        group: 'Actions',
        title: 'Toggle Task Sidebar',
        icon: PanelLeft,
        run: () => {
          close()
          toggleSidebar()
        }
      },
      {
        id: 'act-focus',
        group: 'Actions',
        title: 'Open Focus Timer',
        subtitle: 'Start or manage a focus session',
        icon: Timer,
        run: () => {
          close()
          setFocusPopoverOpen(true)
        }
      },
      {
        id: 'act-gcal-sync',
        group: 'Actions',
        title: gcalEnabled ? 'Sync Google Calendar Now' : 'Configure Google Calendar Sync',
        subtitle: gcalEnabled
          ? 'Pull & push latest calendar changes'
          : 'Open Settings to import JSON key',
        icon: RefreshCw,
        run: () => {
          close()
          if (gcalEnabled) {
            void syncGCalNow()
          } else {
            setSettingsOpen(true)
          }
        }
      },
      {
        id: 'act-settings',
        group: 'Actions',
        title: 'Open Settings',
        icon: Settings,
        run: () => {
          close()
          setSettingsOpen(true)
        }
      }
    ]

    const taskItems: PaletteItem[] = tasks
      .filter((t) => fuzzyMatch(query, `${t.title} ${t.tag ?? ''} ${t.due_date ?? ''}`))
      .slice(0, 12)
      .map((t) => ({
        id: `task-${t.id}`,
        group: 'Tasks',
        title: t.title,
        subtitle: [
          t.status === 'done' ? 'Done' : 'To-do',
          t.tag ? `#${t.tag}` : null,
          t.scheduled_start ? formatTimeShort(t.scheduled_start) : t.due_date
        ]
          .filter(Boolean)
          .join(' · '),
        colorDot: t.category ? CATEGORY_META[t.category]?.color : undefined,
        icon: CheckSquare,
        run: () => {
          close()
          setActiveNav('today')
          selectTask(t.id)
        }
      }))

    const noteItems: PaletteItem[] = notes
      .filter((n) => fuzzyMatch(query, `${n.title} ${n.content_md} ${n.tags.join(' ')}`))
      .slice(0, 12)
      .map((n) => ({
        id: `note-${n.id}`,
        group: 'Notes',
        title: n.title || 'Untitled Note',
        subtitle: `${n.kind === 'daily' ? 'Daily Scratchpad' : n.kind === 'task' ? 'Task Note' : 'Standalone'}${
          n.tags.length > 0 ? ` · #${n.tags.join(' #')}` : ''
        }`,
        icon: FileText,
        run: () => {
          close()
          setActiveNav('notes')
          selectNote(n.id)
        }
      }))

    const matchedActions = actions.filter((a) =>
      fuzzyMatch(query, `${a.title} ${a.subtitle ?? ''}`)
    )

    if (!query.trim()) {
      return [...matchedActions.slice(0, 5), ...taskItems.slice(0, 4), ...noteItems.slice(0, 4)]
    }
    return [...taskItems, ...noteItems, ...matchedActions]
  }, [
    query,
    tasks,
    notes,
    theme,
    setOpen,
    setActiveNav,
    selectTask,
    selectNote,
    jumpToToday,
    setCalendarView,
    toggleTheme,
    setColorPalette,
    toggleSidebar,
    setSettingsOpen,
    setFocusPopoverOpen,
    createStandaloneNote,
    requestQuickAddFocus,
    syncGCalNow,
    gcalEnabled
  ])

  const clampedActiveIndex = items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1)

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (items.length === 0 ? 0 : (i + 1) % items.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (items.length === 0 ? 0 : (i - 1 + items.length) % items.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      items[clampedActiveIndex]?.run()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[13vh] px-4"
      style={{ backgroundColor: 'rgba(10, 11, 16, 0.52)', backdropFilter: 'blur(3px)' }}
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-[560px] rounded-2xl overflow-hidden animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)'
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <Search size={17} style={{ color: 'var(--accent-coral)' }} className="shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Search tasks, notes, daily scratchpads, or actions..."
            className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd
            className="text-[10px] font-mono px-1.5 py-0.5 rounded"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No results matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon
              const isSelected = idx === clampedActiveIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-coral-soft)' : 'transparent'
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.colorDot ? (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.colorDot }}
                      />
                    ) : (
                      <Icon
                        size={15}
                        className="shrink-0"
                        style={{
                          color: isSelected ? 'var(--accent-coral)' : 'var(--text-secondary)'
                        }}
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className="text-[13.5px] font-medium truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div
                          className="text-[11px] truncate"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wider shrink-0"
                    style={{
                      color: isSelected ? 'var(--accent-coral)' : 'var(--text-muted)'
                    }}
                  >
                    {item.group}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
