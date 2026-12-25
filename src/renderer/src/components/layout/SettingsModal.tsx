import { useState } from 'react'
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Moon,
  Plus,
  Quote,
  RefreshCw,
  Sun,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  X,
  Zap
} from 'lucide-react'
import { useJotStore } from '@renderer/store/useJotStore'
import type { CalendarViewMode, ColorPalette, CustomQuote } from '@shared/types'
import { CURATED_QUOTES } from '@renderer/utils/quotes'

const PALETTE_OPTIONS: Array<{
  id: ColorPalette
  name: string
  swatches: [string, string, string]
}> = [
  { id: 'indigo', name: 'Electric Indigo', swatches: ['#4F46E5', '#6366F1', '#14B8A6'] },
  { id: 'emerald', name: 'Emerald Studio', swatches: ['#059669', '#10B981', '#0EA5E9'] },
  { id: 'cobalt', name: 'Cobalt Blue', swatches: ['#2563EB', '#3B82F6', '#111419'] },
  { id: 'teal', name: 'Deep Teal', swatches: ['#0D9488', '#14B8A6', '#111616'] },
  { id: 'violet', name: 'Royal Violet', swatches: ['#7C3AED', '#8B5CF6', '#131218'] },
  { id: 'rose', name: 'Ruby Rose', swatches: ['#E11D48', '#F43F5E', '#141213'] },
  { id: 'copper', name: 'Burnt Copper', swatches: ['#C2410C', '#EA580C', '#141312'] },
  { id: 'coral', name: 'Superlist Coral', swatches: ['#E64A32', '#F25C43', '#1E202B'] }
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
  const reloadSettings = useJotStore((s) => s.reloadSettings)
  const setGCalStatus = useJotStore((s) => s.setGCalStatus)
  const syncGCalNow = useJotStore((s) => s.syncGCalNow)
  const showToast = useJotStore((s) => s.showToast)

  const [calendarIdDraft, setCalendarIdDraft] = useState(settings.gcal_calendar_id)
  const [testing, setTesting] = useState(false)
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null)
  const [copiedEmail, setCopiedEmail] = useState(false)
  const [syncingMirror, setSyncingMirror] = useState(false)
  const [exporting, setExporting] = useState<'db' | 'json' | null>(null)
  const [quoteTextDraft, setQuoteTextDraft] = useState('')
  const [quoteAuthorDraft, setQuoteAuthorDraft] = useState('')

  const handleAddCustomQuote = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanText = quoteTextDraft.trim()
    if (!cleanText) return
    const next: CustomQuote[] = [
      {
        id: crypto.randomUUID(),
        text: cleanText,
        author: quoteAuthorDraft.trim()
      },
      ...settings.custom_quotes
    ]
    await updateSetting('custom_quotes', JSON.stringify(next))
    setQuoteTextDraft('')
    setQuoteAuthorDraft('')
    showToast('Added personal quote')
  }

  const handleRemoveCustomQuote = async (id: string): Promise<void> => {
    const next = settings.custom_quotes.filter((q) => q.id !== id)
    await updateSetting('custom_quotes', JSON.stringify(next))
  }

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

  const handleSelectMirrorDir = async (): Promise<void> => {
    setSyncingMirror(true)
    try {
      const res = await window.api.mirror.selectDir()
      if (res.cancelled) return
      await reloadSettings()
      if (res.ok) {
        showToast(`Mirrored ${res.count ?? 0} files to folder`)
      } else if (res.error) {
        showToast(`Mirror error: ${res.error}`)
      }
    } finally {
      setSyncingMirror(false)
    }
  }

  const handleSyncMirrorNow = async (): Promise<void> => {
    setSyncingMirror(true)
    try {
      const res = await window.api.mirror.syncAll()
      if (res.ok) {
        showToast(`Mirrored ${res.count} Markdown files`)
      } else if (res.error) {
        showToast(`Mirror error: ${res.error}`)
      }
    } finally {
      setSyncingMirror(false)
    }
  }

  const handleClearMirrorDir = async (): Promise<void> => {
    await window.api.mirror.clearDir()
    await reloadSettings()
    showToast('Markdown folder mirroring disabled')
  }

  const handleExportSqlite = async (): Promise<void> => {
    setExporting('db')
    try {
      const res = await window.api.backup.exportSqlite()
      if (res.cancelled) return
      if (res.ok) {
        showToast('SQLite backup exported')
      } else if (res.error) {
        showToast(`Export failed: ${res.error}`)
      }
    } finally {
      setExporting(null)
    }
  }

  const handleExportJson = async (): Promise<void> => {
    setExporting('json')
    try {
      const res = await window.api.backup.exportJson()
      if (res.cancelled) return
      if (res.ok) {
        showToast('JSON backup exported')
      } else if (res.error) {
        showToast(`Export failed: ${res.error}`)
      }
    } finally {
      setExporting(null)
    }
  }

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

          {/* Daily Quote */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Quote size={15} style={{ color: 'var(--accent-coral)' }} />
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Daily Quote
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Rotates across {CURATED_QUOTES.length} built-in quotes
                    {settings.custom_quotes.length > 0
                      ? ` + ${settings.custom_quotes.length} personal`
                      : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={settings.daily_quote_enabled}
                onClick={() =>
                  void updateSetting(
                    'daily_quote_enabled',
                    settings.daily_quote_enabled ? 'false' : 'true'
                  )
                }
                title="Toggle Daily Quote in Today view"
                className="inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0"
                style={{
                  color: settings.daily_quote_enabled ? 'var(--accent-coral)' : 'var(--text-muted)'
                }}
              >
                {settings.daily_quote_enabled ? (
                  <ToggleRight size={28} strokeWidth={1.85} />
                ) : (
                  <ToggleLeft size={28} strokeWidth={1.85} />
                )}
              </button>
            </div>

            {settings.daily_quote_enabled && (
              <div
                className="pt-2.5 space-y-2.5"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <div
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Add your own quotes
                </div>

                <form onSubmit={(e) => void handleAddCustomQuote(e)} className="space-y-1.5">
                  <input
                    type="text"
                    value={quoteTextDraft}
                    onChange={(e) => setQuoteTextDraft(e.target.value)}
                    placeholder="Write a favorite quote or reminder..."
                    className="w-full px-3 py-1.5 rounded-lg text-xs outline-none placeholder:text-[var(--text-muted)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)'
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quoteAuthorDraft}
                      onChange={(e) => setQuoteAuthorDraft(e.target.value)}
                      placeholder="Author (optional)"
                      className="flex-1 px-3 py-1.5 rounded-lg text-xs outline-none placeholder:text-[var(--text-muted)]"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)'
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!quoteTextDraft.trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: 'var(--accent-coral)',
                        color: 'var(--accent-coral-fg)'
                      }}
                    >
                      <Plus size={12} strokeWidth={2.4} />
                      Add
                    </button>
                  </div>
                </form>

                {settings.custom_quotes.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {settings.custom_quotes.map((q) => (
                      <div
                        key={q.id}
                        className="group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg text-xs"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div
                            className="italic leading-snug"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            &ldquo;{q.text}&rdquo;
                          </div>
                          {q.author && (
                            <div
                              className="text-[10.5px] mt-0.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {q.author}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveCustomQuote(q.id)}
                          title="Remove quote"
                          className="p-1 rounded opacity-70 hover:opacity-100 cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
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
                role="switch"
                aria-checked={settings.gcal_enabled}
                disabled={!canEnableSync && !settings.gcal_enabled}
                onClick={() => void handleToggleSync()}
                title={
                  canEnableSync
                    ? 'Toggle two-way sync'
                    : 'Import JSON key and enter Calendar ID first'
                }
                className="inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                style={{
                  color: settings.gcal_enabled ? 'var(--accent-coral)' : 'var(--text-muted)'
                }}
              >
                {settings.gcal_enabled ? (
                  <ToggleRight size={28} strokeWidth={1.85} />
                ) : (
                  <ToggleLeft size={28} strokeWidth={1.85} />
                )}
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
                                { hour: 'numeric', minute: '2-digit', hour12: true }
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

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={gcalStatus.state === 'syncing'}
                    onClick={async () => {
                      const status = await window.api.gcal.fullResync()
                      setGCalStatus(status)
                      showToast('Rebuilt Google Calendar cache from scratch')
                    }}
                    title="Clear cached external Google events and pull a fresh copy (keeps all local tasks & notes)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50 hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    Full resync
                  </button>
                  <button
                    type="button"
                    disabled={gcalStatus.state === 'syncing'}
                    onClick={() => void syncGCalNow()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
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
              </div>
            )}
          </div>

          {/* Desktop Notifications & Quick Capture */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell size={15} style={{ color: 'var(--accent-coral)' }} />
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    5-Minute Pre-Block Alerts
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Native desktop notification before each scheduled time block
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={settings.notifications_enabled}
                onClick={() =>
                  void updateSetting(
                    'notifications_enabled',
                    settings.notifications_enabled ? 'false' : 'true'
                  )
                }
                title="Toggle 5-minute pre-block alerts"
                className="inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0"
                style={{
                  color: settings.notifications_enabled
                    ? 'var(--accent-coral)'
                    : 'var(--text-muted)'
                }}
              >
                {settings.notifications_enabled ? (
                  <ToggleRight size={28} strokeWidth={1.85} />
                ) : (
                  <ToggleLeft size={28} strokeWidth={1.85} />
                )}
              </button>
            </div>

            <div
              className="flex items-center justify-between pt-2.5 text-xs"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Zap size={12} style={{ color: 'var(--accent-coral)' }} />
                Global Quick Capture
              </span>
              <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Alt+Space / Ctrl+Shift+A
              </span>
            </div>
          </div>

          {/* Plain Markdown Folder Mirroring */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center gap-2">
              <FolderOpen size={15} style={{ color: 'var(--accent-coral)' }} />
              <div>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Plain Markdown Folder Mirroring
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Auto-mirror daily/, notes/, and tasks/ as portable .md files
                </div>
              </div>
            </div>

            {settings.md_mirror_dir ? (
              <div
                className="rounded-lg p-2.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-mono truncate"
                    style={{ color: 'var(--text-primary)' }}
                    title={settings.md_mirror_dir}
                  >
                    {settings.md_mirror_dir}
                  </span>
                  <button
                    type="button"
                    onClick={() => void window.api.mirror.openDir()}
                    title="Open folder"
                    className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0 cursor-pointer hover:underline"
                    style={{ color: 'var(--accent-coral)' }}
                  >
                    Open
                    <ExternalLink size={11} />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    disabled={syncingMirror}
                    onClick={() => void handleSyncMirrorNow()}
                    className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:underline disabled:opacity-50"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <RefreshCw size={11} className={syncingMirror ? 'animate-spin' : ''} />
                    {syncingMirror ? 'Syncing...' : 'Re-sync all files'}
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleSelectMirrorDir()}
                      className="cursor-pointer hover:underline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleClearMirrorDir()}
                      className="cursor-pointer hover:text-[var(--danger)]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Disable
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={syncingMirror}
                onClick={() => void handleSelectMirrorDir()}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px dashed var(--border-strong)'
                }}
              >
                <FolderOpen size={13} style={{ color: 'var(--accent-coral)' }} />
                {syncingMirror ? 'Mirroring...' : 'Choose Mirror Folder'}
              </button>
            )}
          </div>

          {/* One-Click Backup Export */}
          <div
            className="rounded-xl p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex items-center gap-2">
              <Database size={15} style={{ color: 'var(--accent-coral)' }} />
              <div>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Local Backup Export
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Save a full WAL-safe SQLite copy or portable JSON archive
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExportSqlite()}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                <Download size={12} />
                {exporting === 'db' ? 'Exporting...' : 'Export SQLite (.db)'}
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExportJson()}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                <Download size={12} />
                {exporting === 'json' ? 'Exporting...' : 'Export JSON'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
