import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, CornerDownLeft, FileText, Inbox, Plus } from 'lucide-react'
import { CATEGORY_META } from '@shared/types'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import { formatDuration } from '@renderer/utils/dateUtils'
import { JotLogo } from '@renderer/components/layout/JotLogo'

export function QuickCaptureModal(): React.JSX.Element {
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'task' | 'note'>('task')
  const [destination, setDestination] = useState<'today' | 'inbox'>('today')
  const inputRef = useRef<HTMLInputElement>(null)

  // Hydrate theme + palette and transparent body background for frameless floating window
  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'

    const syncTheme = async (): Promise<void> => {
      const settings = await window.api.settings.getAll()
      document.documentElement.setAttribute('data-theme', settings.theme)
      document.documentElement.setAttribute('data-palette', settings.color_palette)
    }

    void syncTheme()
    inputRef.current?.focus()

    const onWindowFocus = (): void => {
      void syncTheme()
      setTimeout(() => inputRef.current?.focus(), 0)
    }

    window.addEventListener('focus', onWindowFocus)
    return () => window.removeEventListener('focus', onWindowFocus)
  }, [])

  const parsedPreview = useMemo(() => {
    if (mode !== 'task' || !text.trim()) return null
    return parseQuickTaskInput(text)
  }, [mode, text])

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!text.trim()) {
      await window.api.quickCapture.hide()
      return
    }
    await window.api.quickCapture.submit({
      mode,
      text: text.trim(),
      destination
    })
    setText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setText('')
      void window.api.quickCapture.hide()
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      if (mode === 'task') {
        setDestination((d) => (d === 'today' ? 'inbox' : 'today'))
      }
    }
  }

  return (
    <div className="w-full h-full px-6 pt-5 pb-7 flex items-start justify-center bg-transparent select-none">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onKeyDown={handleKeyDown}
        className="w-full rounded-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 8px 18px rgba(0, 0, 0, 0.18), 0 1px 3px rgba(0, 0, 0, 0.08)'
        }}
      >
        {/* Main Input Row */}
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <span style={{ color: 'var(--accent-coral)' }} className="shrink-0 flex items-center">
            <JotLogo size={20} />
          </span>

          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              mode === 'task'
                ? 'Quick capture task... (e.g. Review PR 30m #deep)'
                : "Jot a quick bullet into Today's Scratchpad..."
            }
            className="flex-1 bg-transparent text-[15px] font-medium outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />

          <button
            type="submit"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--accent-coral)',
              color: 'var(--accent-coral-fg)'
            }}
          >
            Save
            <CornerDownLeft size={11} />
          </button>
        </div>

        {/* Bottom Mode / Destination & Live Parse Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('task')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === 'task' ? 'var(--accent-coral-soft)' : 'transparent',
                color: mode === 'task' ? 'var(--accent-coral)' : 'var(--text-muted)'
              }}
            >
              <Plus size={11} />
              Task
            </button>
            <button
              type="button"
              onClick={() => setMode('note')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === 'note' ? 'var(--accent-coral-soft)' : 'transparent',
                color: mode === 'note' ? 'var(--accent-coral)' : 'var(--text-muted)'
              }}
            >
              <FileText size={11} />
              Scratchpad
            </button>

            {mode === 'task' && (
              <>
                <span
                  className="w-px h-3 mx-1"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />
                <button
                  type="button"
                  onClick={() => setDestination((d) => (d === 'today' ? 'inbox' : 'today'))}
                  title="Press Tab to toggle destination"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  {destination === 'today' ? <CalendarDays size={11} /> : <Inbox size={11} />}
                  {destination === 'today' ? 'Today' : 'Inbox'}
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {parsedPreview && (parsedPreview.tag || parsedPreview.duration_min !== null) ? (
              <>
                {parsedPreview.duration_min !== null && (
                  <span
                    className="px-1.5 py-0.5 rounded tabular-nums font-medium"
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
                  >
                    {formatDuration(parsedPreview.duration_min)}
                  </span>
                )}
                {parsedPreview.tag && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium"
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: CATEGORY_META[parsedPreview.category ?? 'mint'].color
                      }}
                    />
                    #{parsedPreview.tag}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>
                {mode === 'task' ? 'Tab: Today/Inbox · Esc: Close' : 'Enter: Append · Esc: Close'}
              </span>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
