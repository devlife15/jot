import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Columns3,
  FileText,
  FolderKanban,
  History,
  Inbox,
  Moon,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Sun,
  Timer
} from 'lucide-react'
import type { NavSection } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatDateKey, getTodayKey } from '@renderer/utils/dateUtils'
import { JotLogo } from './JotLogo'

interface NavItem {
  id: NavSection
  label: string
  icon: typeof Inbox
  shortcut?: string
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'today', label: 'Today', icon: CalendarDays },
  { id: 'overdue', label: 'Overdue', icon: History },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarRange },
  { id: 'planner', label: 'Weekly Planner', icon: Columns3 },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'routines', label: 'Routines', icon: Repeat },
  { id: 'calendar', label: 'Deskpad Calendar', icon: Calendar },
  { id: 'notes', label: 'Notes', icon: FileText }
]

export function LeftRail(): React.JSX.Element {
  const activeNav = useJotStore((s) => s.activeNav)
  const setActiveNav = useJotStore((s) => s.setActiveNav)
  const tasks = useJotStore((s) => s.tasks)
  const theme = useJotStore((s) => s.settings.theme)
  const gcalEnabled = useJotStore((s) => s.settings.gcal_enabled)
  const gcalStatus = useJotStore((s) => s.gcalStatus)
  const focusState = useJotStore((s) => s.focusState)
  const focusPopoverOpen = useJotStore((s) => s.focusPopoverOpen)
  const toggleTheme = useJotStore((s) => s.toggleTheme)
  const setCommandPaletteOpen = useJotStore((s) => s.setCommandPaletteOpen)
  const setSettingsOpen = useJotStore((s) => s.setSettingsOpen)
  const setFocusPopoverOpen = useJotStore((s) => s.setFocusPopoverOpen)
  const syncGCalNow = useJotStore((s) => s.syncGCalNow)

  const syncDotColor =
    gcalStatus.state === 'synced' || gcalStatus.state === 'idle'
      ? '#4ADE80'
      : gcalStatus.state === 'syncing'
        ? '#FFFFFF'
        : gcalStatus.state === 'offline'
          ? '#FBBF24'
          : gcalStatus.state === 'error'
            ? '#FDA4AF'
            : 'rgba(255, 255, 255, 0.45)'

  const syncTooltip = !gcalEnabled
    ? 'Configure Google Calendar Sync in Settings'
    : gcalStatus.state === 'syncing'
      ? 'Syncing Google Calendar...'
      : gcalStatus.state === 'error'
        ? `Sync error: ${gcalStatus.lastError ?? 'Check Settings'} (Click to retry)`
        : gcalStatus.state === 'offline'
          ? `Offline · ${gcalStatus.pendingCount} change(s) queued`
          : gcalStatus.lastSyncedAt
            ? `Google Calendar synced at ${new Date(gcalStatus.lastSyncedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })} (Click to sync now)`
            : 'Click to sync Google Calendar'

  const todayKey = getTodayKey()
  const localTodoTasks = tasks.filter((t) => !t.is_external_gcal && t.status === 'todo')
  const inboxCount = localTodoTasks.filter((t) => !t.due_date && !t.scheduled_start).length
  const todayCount = localTodoTasks.filter((t) => {
    const effective = t.scheduled_start ? formatDateKey(new Date(t.scheduled_start)) : t.due_date
    return effective === todayKey
  }).length
  const overdueCount = localTodoTasks.filter((t) => {
    if (t.routine_id) return false
    const effective = t.scheduled_start ? formatDateKey(new Date(t.scheduled_start)) : t.due_date
    return effective !== null && effective < todayKey
  }).length

  const getBadge = (id: NavSection): number => {
    if (id === 'inbox') return inboxCount
    if (id === 'today') return todayCount
    if (id === 'overdue') return overdueCount
    return 0
  }

  return (
    <aside
      className="flex flex-col items-center justify-between h-full shrink-0 select-none py-3 transition-colors"
      style={{
        width: 56,
        backgroundColor: 'var(--bg-rail)',
        borderRight: '1px solid var(--rail-border)'
      }}
    >
      {/* Top: Brand Mark + Primary Nav */}
      <div className="flex flex-col items-center gap-2 w-full">
        {/* Jot Mark */}
        <button
          type="button"
          onClick={() => setActiveNav('today')}
          title="Jot"
          className="w-9 h-9 rounded-xl flex items-center justify-center mb-2 transition-all active:scale-95 cursor-pointer hover:bg-[var(--rail-hover)]"
          style={{
            color: 'var(--rail-fg)'
          }}
        >
          <JotLogo size={24} />
        </button>

        {/* Quick Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl/Cmd + K)"
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer mb-1 hover:bg-[var(--rail-hover)] hover:text-[var(--rail-fg)]"
          style={{ color: 'var(--rail-fg-muted)' }}
        >
          <Search size={17} strokeWidth={1.9} />
        </button>

        <div className="w-6 h-px my-0.5" style={{ backgroundColor: 'var(--rail-divider)' }} />

        {/* Navigation Icons */}
        <nav className="flex flex-col items-center gap-1.5 w-full px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeNav === item.id
            const badge = getBadge(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                title={item.label}
                className="relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--rail-hover)]"
                style={{
                  backgroundColor: isActive ? 'var(--rail-active-bg)' : 'transparent',
                  color: isActive ? 'var(--rail-fg)' : 'var(--rail-fg-muted)'
                }}
              >
                {isActive && (
                  <span
                    className="absolute -left-2 top-2 bottom-2 w-[3px] rounded-r-full"
                    style={{ backgroundColor: 'var(--rail-fg)' }}
                  />
                )}
                <Icon size={19} strokeWidth={isActive ? 2.1 : 1.75} />
                {badge > 0 && (
                  <span
                    className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums leading-none"
                    style={{
                      backgroundColor: isActive
                        ? 'var(--rail-badge-bg)'
                        : 'rgba(255, 255, 255, 0.2)',
                      color: isActive ? 'var(--rail-badge-fg)' : 'var(--rail-fg)'
                    }}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom: Focus Timer, Sync Status, Theme Toggle, Settings */}
      <div className="flex flex-col items-center gap-1.5 w-full px-2">
        <button
          type="button"
          onClick={() => setFocusPopoverOpen(!focusPopoverOpen)}
          title={
            focusState.active
              ? `Focus: ${focusState.title} (${Math.floor(focusState.remainingSeconds / 60)}:${String(focusState.remainingSeconds % 60).padStart(2, '0')})`
              : 'Focus Timer'
          }
          className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--rail-hover)] hover:text-[var(--rail-fg)]"
          style={{
            backgroundColor: focusPopoverOpen ? 'var(--rail-active-bg)' : 'transparent',
            color: focusState.active || focusPopoverOpen ? 'var(--rail-fg)' : 'var(--rail-fg-muted)'
          }}
        >
          <Timer size={18} strokeWidth={focusState.active ? 2.1 : 1.75} />
          {focusState.active && (
            <span
              className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${focusState.paused ? '' : 'animate-pulse'}`}
              style={{
                backgroundColor: focusState.paused ? '#FBBF24' : '#4ADE80',
                boxShadow: '0 0 0 1.5px var(--bg-rail)'
              }}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (gcalEnabled && gcalStatus.hasKeyFile) {
              void syncGCalNow()
            } else {
              setSettingsOpen(true)
            }
          }}
          title={syncTooltip}
          className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--rail-hover)] hover:text-[var(--rail-fg)]"
          style={{
            color: gcalStatus.state === 'syncing' ? 'var(--rail-fg)' : 'var(--rail-fg-muted)'
          }}
        >
          <RefreshCw
            size={16}
            strokeWidth={1.8}
            className={gcalStatus.state === 'syncing' ? 'animate-spin' : ''}
          />
          <span
            className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: syncDotColor,
              boxShadow: '0 0 0 1.5px var(--bg-rail)'
            }}
          />
        </button>

        <button
          type="button"
          onClick={() => void toggleTheme()}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--rail-hover)] hover:text-[var(--rail-fg)]"
          style={{ color: 'var(--rail-fg-muted)' }}
        >
          {theme === 'dark' ? (
            <Sun size={18} strokeWidth={1.75} />
          ) : (
            <Moon size={18} strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Settings"
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--rail-hover)] hover:text-[var(--rail-fg)]"
          style={{ color: 'var(--rail-fg-muted)' }}
        >
          <Settings size={18} strokeWidth={1.75} />
        </button>
      </div>
    </aside>
  )
}
