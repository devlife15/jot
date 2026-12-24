import {
  Calendar,
  CalendarDays,
  CalendarRange,
  FileText,
  Inbox,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Timer
} from 'lucide-react'
import type { NavSection } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import { getTodayKey } from '@renderer/utils/dateUtils'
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
  { id: 'upcoming', label: 'Upcoming', icon: CalendarRange },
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
  const toggleTheme = useJotStore((s) => s.toggleTheme)
  const setCommandPaletteOpen = useJotStore((s) => s.setCommandPaletteOpen)
  const setSettingsOpen = useJotStore((s) => s.setSettingsOpen)
  const syncGCalNow = useJotStore((s) => s.syncGCalNow)
  const showToast = useJotStore((s) => s.showToast)

  const syncDotColor =
    gcalStatus.state === 'synced' || gcalStatus.state === 'idle'
      ? '#10B981'
      : gcalStatus.state === 'syncing'
        ? 'var(--accent-coral)'
        : gcalStatus.state === 'offline'
          ? '#F59E0B'
          : gcalStatus.state === 'error'
            ? 'var(--danger)'
            : 'var(--text-muted)'

  const syncTooltip = !gcalEnabled
    ? 'Configure Google Calendar Sync in Settings'
    : gcalStatus.state === 'syncing'
      ? 'Syncing Google Calendar...'
      : gcalStatus.state === 'error'
        ? `Sync error: ${gcalStatus.lastError ?? 'Check Settings'} (Click to retry)`
        : gcalStatus.state === 'offline'
          ? `Offline · ${gcalStatus.pendingCount} change(s) queued`
          : gcalStatus.lastSyncedAt
            ? `Google Calendar synced at ${new Date(gcalStatus.lastSyncedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })} (Click to sync now)`
            : 'Click to sync Google Calendar'

  const todayKey = getTodayKey()
  const inboxCount = tasks.filter(
    (t) => t.status === 'todo' && !t.due_date && !t.scheduled_start
  ).length
  const todayCount = tasks.filter(
    (t) =>
      t.status === 'todo' &&
      (t.due_date === todayKey || (t.scheduled_start && t.scheduled_start.startsWith(todayKey)))
  ).length

  const getBadge = (id: NavSection): number => {
    if (id === 'inbox') return inboxCount
    if (id === 'today') return todayCount
    return 0
  }

  return (
    <aside
      className="flex flex-col items-center justify-between h-full shrink-0 select-none py-3"
      style={{
        width: 56,
        backgroundColor: 'var(--bg-rail)',
        borderRight: '1px solid var(--border-subtle)'
      }}
    >
      {/* Top: Brand Mark + Primary Nav */}
      <div className="flex flex-col items-center gap-2 w-full">
        {/* Jot Mark */}
        <button
          type="button"
          onClick={() => setActiveNav('today')}
          title="Jot"
          className="w-9 h-9 rounded-xl flex items-center justify-center mb-2 transition-transform active:scale-95 cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{
            color: 'var(--accent-coral)'
          }}
        >
          <JotLogo size={24} />
        </button>

        {/* Quick Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl/Cmd + K)"
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer mb-1 hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Search size={17} strokeWidth={1.9} />
        </button>

        <div className="w-6 h-px my-0.5" style={{ backgroundColor: 'var(--border-subtle)' }} />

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
                className="relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive ? 'var(--accent-coral-soft)' : 'transparent',
                  color: isActive ? 'var(--accent-coral)' : 'var(--text-secondary)'
                }}
              >
                {isActive && (
                  <span
                    className="absolute -left-2 top-2 bottom-2 w-[3px] rounded-r-full"
                    style={{ backgroundColor: 'var(--accent-coral)' }}
                  />
                )}
                <Icon size={19} strokeWidth={isActive ? 2.1 : 1.75} />
                {badge > 0 && (
                  <span
                    className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full text-[10px] font-semibold flex items-center justify-center tabular-nums leading-none"
                    style={{
                      backgroundColor: isActive ? 'var(--accent-coral)' : 'var(--bg-elevated)',
                      color: isActive ? 'var(--accent-coral-fg)' : 'var(--text-secondary)',
                      border: isActive ? 'none' : '1px solid var(--border-strong)'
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
          onClick={() => showToast('Focus Timer & System Tray coming in Phase 3')}
          title="Focus Timer (Phase 3)"
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Timer size={18} strokeWidth={1.75} />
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
          className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{
            color:
              gcalStatus.state === 'error'
                ? 'var(--danger)'
                : gcalStatus.state === 'syncing'
                  ? 'var(--accent-coral)'
                  : 'var(--text-secondary)'
          }}
        >
          <RefreshCw
            size={16}
            strokeWidth={1.8}
            className={gcalStatus.state === 'syncing' ? 'animate-spin' : ''}
          />
          <span
            className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: syncDotColor }}
          />
        </button>

        <button
          type="button"
          onClick={() => void toggleTheme()}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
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
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Settings size={18} strokeWidth={1.75} />
        </button>
      </div>
    </aside>
  )
}
