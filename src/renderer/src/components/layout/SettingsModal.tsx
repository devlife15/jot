import { useState } from 'react'
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  KeyRound,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { useJotStore } from '@renderer/store/useJotStore'
import type { CalendarViewMode, ColorPalette } from '@shared/types'

const PALETTE_OPTIONS: Array<{
  id: ColorPalette
  name: string
  swatches: [string, string, string]
}> = [
  { id: 'monochrome', name: 'Monochrome', swatches: ['#0D0D0D', '#737373', '#E6E6E6'] },
  { id: 'indigo', name: 'Electric Indigo', swatches: ['#6366F1', '#14B8A6', '#8B5CF6'] },
  { id: 'coral', name: 'Superlist Coral', swatches: ['#F25C43', '#1E202B', '#14B8A6'] },
  { id: 'emerald', name: 'Emerald Studio', swatches: ['#10B981', '#0EA5E9', '#1B1E1C'] },
  { id: 'paper', name: 'Warm Paper', swatches: ['#181715', '#E9EFEA', '#F6F4EF'] }
]

export function SettingsModal(): React.JSX.Element | null {
  const settingsOpen = useJotStore((s) => s.settingsOpen)
  if (!settingsOpen) return null
  return <SettingsModalContent />
}

function SettingsModalContent(): React.JSX.Element {
  const setSettingsOpen = useJotStore((s) => s.setSettingsOpen)
  const settings = useJotStore((s) => s.settings)
  const gcalStatus = useJotStore((s) => s.gcalStatus)
  const setTheme = useJotStore((s) => s.setTheme)
  const setColorPalette = useJotStore((s) => s.setColorPalette)
  const setCalendarView = useJotStore((s) => s.setCalendarView)
  const updateSetting = useJotStore((s) => s.updateSetting)
  const setGCalStatus = useJotStore((s) => s.setGCalStatus)
  const syncGCalNow = useJotStore((s) => s.syncGCalNow)
  const showToast = useJotStore((s) => s.showToast)

  const [calendarIdDraft, setCalendarIdDraft] = useState(settings.gcal_calendar_id)
  const [testing, setTesting] = useState(false)
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null)
  const [copiedEmail, setCopiedEmail] = useState(false)

  const commitCalendarId = async (): Promise<void> => {
    const trimmed = calendarIdDraft.trim()
    if (trimmed !== settings.gcal_calendar_id) {
      await updateSetting('gcal_calendar_id', trimmed)
      setTestFeedback(null)
    }
  }

  const handleImportKey = async (): Promise<void> => {
    setTestFeedback(null)
    const result = await window.api.gcal.importKey()
    if (result.cancelled) return
    if (result.ok) {
      const nextStatus = await window.api.gcal.getStatus()
      setGCalStatus(nextStatus)
      showToast('Service Account key imported securely')
    } else if (result.error) {
      setTestFeedback({ ok: false, message: result.error })
    }
  }

  const handleRemoveKey = async (): Promise<void> => {
    const nextStatus = await window.api.gcal.removeKey()
    setGCalStatus(nextStatus)
    await updateSetting('gcal_enabled', 'false')
    setTestFeedback(null)
    showToast('Service Account key removed')
  }

  const handleCopyEmail = (): void => {
    if (!gcalStatus.serviceAccountEmail) return
    void navigator.clipboard.writeText(gcalStatus.serviceAccountEmail)
    setCopiedEmail(true)
    setTimeout(() => setCopiedEmail(false), 1800)
  }

  const handleTestConnection = async (): Promise<void> => {
    await commitCalendarId()
    setTesting(true)
    setTestFeedback(null)
    try {
      const res = await window.api.gcal.testConnection(calendarIdDraft.trim())
      if (res.ok) {
        setTestFeedback({
          ok: true,
          message: `Connected to "${res.summary ?? calendarIdDraft.trim()}"`
        })
      } else {
        setTestFeedback({
          ok: false,
          message: res.error ?? 'Connection failed'
        })
      }
    } finally {
      setTesting(false)
    }
  }

  const handleToggleSync = async (): Promise<void> => {
    await commitCalendarId()
    const next = !settings.gcal_enabled
    await updateSetting('gcal_enabled', next ? 'true' : 'false')
    const nextStatus = await window.api.gcal.getStatus()
    setGCalStatus(nextStatus)
  }

  const canEnableSync = gcalStatus.hasKeyFile && calendarIdDraft.trim().length > 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 11, 16, 0.58)', backdropFilter: 'blur(3px)' }}
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-[500px] max-h-[88vh] flex flex-col rounded-2xl overflow-hidden animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div>
            <h2
              className="font-display font-bold text-[18px] tracking-[-0.02em]"
              style={{ color: 'var(--text-primary)' }}
            >
              Settings
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Personal local-first preferences &amp; Google Calendar sync
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Theme */}
          <div className="space-y-2">
            <label
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              Appearance
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void setTheme('dark')}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    settings.theme === 'dark' ? 'var(--accent-coral-soft)' : 'var(--bg-canvas)',
                  color:
                    settings.theme === 'dark' ? 'var(--accent-coral)' : 'var(--text-secondary)',
                  border:
                    settings.theme === 'dark'
                      ? '1px solid var(--accent-coral)'
                      : '1px solid var(--border-subtle)'
                }}
              >
                <Moon size={15} />
                Dark
              </button>
              <button
                type="button"
                onClick={() => void setTheme('light')}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    settings.theme === 'light' ? 'var(--accent-coral-soft)' : 'var(--bg-canvas)',
                  color:
                    settings.theme === 'light' ? 'var(--accent-coral)' : 'var(--text-secondary)',
                  border:
                    settings.theme === 'light'
                      ? '1px solid var(--accent-coral)'
                      : '1px solid var(--border-subtle)'
                }}
              >
                <Sun size={15} />
                Light
              </button>
            </div>

            {/* Theme Palette / Look Picker */}
            <div className="grid grid-cols-2 gap-2 pt-1.5">
              {PALETTE_OPTIONS.map((opt) => {
                const active = settings.color_palette === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void setColorPalette(opt.id)}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent-coral)' : 'var(--text-secondary)',
                      border: active
                        ? '1px solid var(--accent-coral)'
                        : '1px solid var(--border-subtle)'
                    }}
                  >
                    <span className="truncate">{opt.name}</span>
                    <span className="flex items-center -space-x-1 shrink-0">
                      {opt.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full"
                          style={{
                            backgroundColor: hex,
                            border: '1.5px solid var(--bg-canvas)'
                          }}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Default Calendar View */}
          <div className="space-y-2">
            <label
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              Calendar Grid Density
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['day', '3day', 'week'] as CalendarViewMode[]).map((mode) => {
                const active = settings.calendar_view === mode
                const label = mode === 'day' ? 'Day' : mode === '3day' ? '3-Day' : 'Week'
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void setCalendarView(mode)}
                    className="py-2 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent-coral)' : 'var(--text-secondary)',
                      border: active
                        ? '1px solid var(--accent-coral)'
                        : '1px solid var(--border-subtle)'
                    }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Two-Way Google Calendar Sync */}
          <div
            className="rounded-xl p-4 space-y-3.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar size={15} style={{ color: 'var(--accent-coral)' }} />
                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Google Calendar Sync
                </span>
              </div>

              {/* Enable / Disable Toggle */}
              <button
                type="button"
                disabled={!canEnableSync && !settings.gcal_enabled}
                onClick={() => void handleToggleSync()}
                title={
                  canEnableSync
                    ? 'Toggle two-way sync'
                    : 'Import JSON key and enter Calendar ID first'
                }
                className="relative w-10 h-5 rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: settings.gcal_enabled
                    ? 'var(--accent-coral)'
                    : 'var(--border-strong)'
                }}
              >
                <span
                  className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform"
                  style={{
                    backgroundColor: settings.gcal_enabled
                      ? 'var(--accent-coral-fg)'
                      : 'var(--text-primary)',
                    transform: settings.gcal_enabled ? 'translateX(20px)' : 'translateX(0)'
                  }}
                />
              </button>
            </div>

            {/* Step 1: Service Account JSON Key */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                1. Service Account JSON Key
              </div>

              {gcalStatus.hasKeyFile ? (
                <div
                  className="rounded-lg p-2.5 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <KeyRound size={13} className="shrink-0" style={{ color: '#10B981' }} />
                      <span
                        className="text-xs font-mono truncate"
                        style={{ color: 'var(--text-primary)' }}
                        title={gcalStatus.serviceAccountEmail ?? ''}
                      >
                        {gcalStatus.serviceAccountEmail}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      title="Copy Service Account email to share your Google Calendar"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium shrink-0 cursor-pointer hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--accent-coral)' }}
                    >
                      {copiedEmail ? <Check size={11} /> : <Copy size={11} />}
                      {copiedEmail ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-muted)' }}>
                      Share your Google Calendar with this email (&ldquo;Make changes&rdquo;)
                    </span>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <button
                        type="button"
                        onClick={() => void handleImportKey()}
                        className="cursor-pointer hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveKey()}
                        title="Remove stored key"
                        className="cursor-pointer hover:text-[var(--danger)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleImportKey()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px dashed var(--border-strong)'
                  }}
                >
                  <Upload size={13} style={{ color: 'var(--accent-coral)' }} />
                  Select Service Account .json Key
                </button>
              )}
            </div>

            {/* Step 2: Calendar ID */}
            <div className="space-y-1.5">
              <label
                className="block text-[11px] font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                2. Target Google Calendar ID
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={calendarIdDraft}
                  onChange={(e) => setCalendarIdDraft(e.target.value)}
                  onBlur={() => void commitCalendarId()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitCalendarId()
                  }}
                  placeholder="your.email@gmail.com"
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs outline-none placeholder:text-[var(--text-muted)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-strong)'
                  }}
                />
                <button
                  type="button"
                  disabled={!canEnableSync || testing}
                  onClick={() => void handleTestConnection()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-strong)'
                  }}
                >
                  {testing ? 'Testing...' : 'Test'}
                </button>
              </div>
            </div>

            {/* Connection Test Feedback */}
            {testFeedback && (
              <div
                className="flex items-start gap-2 rounded-lg p-2.5 text-xs"
                style={{
                  backgroundColor: testFeedback.ok
                    ? 'rgba(16, 185, 129, 0.12)'
                    : 'var(--danger-soft)',
                  color: testFeedback.ok ? '#10B981' : 'var(--danger)'
                }}
              >
                {testFeedback.ok ? (
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                )}
                <span className="leading-snug">{testFeedback.message}</span>
              </div>
            )}

            {/* Live Sync Status & Manual Refresh */}
            {settings.gcal_enabled && (
              <div
                className="flex items-center justify-between pt-2.5 text-xs"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="min-w-0 pr-2">
                  <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                    {gcalStatus.state === 'syncing'
                      ? 'Syncing with Google Calendar...'
                      : gcalStatus.state === 'offline'
                        ? `Offline (${gcalStatus.pendingCount} queued)`
                        : gcalStatus.state === 'error'
                          ? 'Sync error'
                          : gcalStatus.lastSyncedAt
                            ? `Synced at ${new Date(gcalStatus.lastSyncedAt).toLocaleTimeString(
                                'en-US',
                                { hour: '2-digit', minute: '2-digit', hour12: false }
                              )}`
                            : 'Ready to sync'}
                  </div>
                  {gcalStatus.lastError && (
                    <div
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: 'var(--danger)' }}
                      title={gcalStatus.lastError}
                    >
                      {gcalStatus.lastError}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={gcalStatus.state === 'syncing'}
                  onClick={() => void syncGCalNow()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral)'
                  }}
                >
                  <RefreshCw
                    size={12}
                    className={gcalStatus.state === 'syncing' ? 'animate-spin' : ''}
                  />
                  Sync now
                </button>
              </div>
            )}
          </div>

          {/* Phase 3 Preview */}
          <div
            className="rounded-xl p-3.5 flex items-center gap-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <FolderOpen size={15} style={{ color: 'var(--text-secondary)' }} />
            <div className="flex-1">
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Plain Markdown Folder Mirroring
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Auto-export YAML-frontmatter .md files locally — Phase 3
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
