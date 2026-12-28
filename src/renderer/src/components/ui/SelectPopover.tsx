import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Hash, Plus, Search, X } from 'lucide-react'
import { FloatingPopover } from './Popover'

export interface PickerOption {
  id: string
  label: string
  hint?: string
  dotColor?: string
  icon?: React.ReactNode
  selected?: boolean
  danger?: boolean
  onSelect: () => void
}

interface SelectPopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  onClose: () => void
  width?: number
  align?: 'left' | 'right'
  searchable?: boolean
  searchPlaceholder?: string
  headerText?: string
  options: PickerOption[]
  footerOptions?: PickerOption[]
  emptyText?: string
}

export function SelectPopover(props: SelectPopoverProps): React.JSX.Element | null {
  if (!props.open || !props.anchorEl) return null
  return <SelectPopoverContent {...props} />
}

function SelectPopoverContent({
  open,
  anchorEl,
  onClose,
  width = 256,
  align = 'left',
  searchable = false,
  searchPlaceholder = 'Filter...',
  headerText,
  options,
  footerOptions,
  emptyText = 'No matches'
}: SelectPopoverProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!searchable) return
    const raf = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(raf)
  }, [searchable])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || (opt.hint && opt.hint.toLowerCase().includes(q))
    )
  }, [options, query])

  return (
    <FloatingPopover open={open} anchorEl={anchorEl} onClose={onClose} width={width} align={align}>
      <div className="flex flex-col select-none">
        {searchable && (
          <div
            className="flex items-center gap-2 px-3 py-2.5"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <Search size={13.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="flex-1 min-w-0 bg-transparent text-[13px] font-medium outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
        )}

        {headerText && (
          <div
            className="px-3.5 pt-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {headerText}
          </div>
        )}

        <div className="max-h-[248px] overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div
              className="px-3 py-4 text-center text-[12px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {emptyText}
            </div>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  opt.onSelect()
                  onClose()
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  backgroundColor: opt.selected ? 'var(--accent-coral-soft)' : undefined,
                  color: opt.danger
                    ? 'var(--danger)'
                    : opt.selected
                      ? 'var(--accent-coral)'
                      : 'var(--text-primary)'
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {opt.dotColor && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                  )}
                  {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {opt.hint && (
                    <span
                      className="text-[11px] font-normal tabular-nums"
                      style={{
                        color: opt.selected ? 'var(--accent-coral)' : 'var(--text-muted)'
                      }}
                    >
                      {opt.hint}
                    </span>
                  )}
                  {opt.selected && <Check size={13} />}
                </span>
              </button>
            ))
          )}
        </div>

        {footerOptions && footerOptions.length > 0 && (
          <div
            className="p-1.5 space-y-0.5"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            {footerOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  opt.onSelect()
                  onClose()
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: opt.danger ? 'var(--danger)' : 'var(--text-secondary)' }}
              >
                {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </FloatingPopover>
  )
}

interface TagPickerPopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  onClose: () => void
  value: string | null
  existingTags: string[]
  align?: 'left' | 'right'
  onChange: (tag: string | null) => void
}

export function TagPickerPopover(props: TagPickerPopoverProps): React.JSX.Element | null {
  if (!props.open || !props.anchorEl) return null
  return <TagPickerPopoverContent {...props} />
}

function TagPickerPopoverContent({
  open,
  anchorEl,
  onClose,
  value,
  existingTags,
  align = 'left',
  onChange
}: TagPickerPopoverProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const raf = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(raf)
  }, [])

  const cleanedQuery = query.trim().replace(/^#/, '')

  const filteredTags = useMemo(() => {
    const q = cleanedQuery.toLowerCase()
    if (!q) return existingTags
    return existingTags.filter((tag) => tag.toLowerCase().includes(q))
  }, [existingTags, cleanedQuery])

  const exactMatchExists = useMemo(
    () => existingTags.some((t) => t.toLowerCase() === cleanedQuery.toLowerCase()),
    [existingTags, cleanedQuery]
  )

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!cleanedQuery) return
    const existing = existingTags.find((t) => t.toLowerCase() === cleanedQuery.toLowerCase())
    onChange(existing ?? cleanedQuery)
    onClose()
  }

  return (
    <FloatingPopover open={open} anchorEl={anchorEl} onClose={onClose} width={252} align={align}>
      <div className="flex flex-col select-none">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-3 py-2.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <Hash size={13.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or create tag..."
            className="flex-1 min-w-0 bg-transparent text-[13px] font-medium outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />
        </form>

        <div className="max-h-[216px] overflow-y-auto p-1.5 space-y-0.5">
          {cleanedQuery && !exactMatchExists && (
            <button
              type="button"
              onClick={() => {
                onChange(cleanedQuery)
                onClose()
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--accent-coral)' }}
            >
              <Plus size={13.5} />
              <span className="truncate">Create &quot;#{cleanedQuery}&quot;</span>
            </button>
          )}

          {filteredTags.length === 0 && !cleanedQuery ? (
            <div
              className="px-3 py-4 text-center text-[12px]"
              style={{ color: 'var(--text-muted)' }}
            >
              Type above to create your first tag
            </div>
          ) : (
            filteredTags.map((tag) => {
              const active = value === tag
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    onChange(active ? null : tag)
                    onClose()
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: active ? 'var(--accent-coral-soft)' : undefined,
                    color: active ? 'var(--accent-coral)' : 'var(--text-primary)'
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Hash
                      size={13}
                      className="shrink-0"
                      style={{ color: active ? 'var(--accent-coral)' : 'var(--text-muted)' }}
                    />
                    <span className="truncate">{tag}</span>
                  </span>
                  {active && <Check size={13} />}
                </button>
              )
            })
          )}
        </div>

        {value && (
          <div className="p-1.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                onChange(null)
                onClose()
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={13} />
              Remove tag
            </button>
          </div>
        )}
      </div>
    </FloatingPopover>
  )
}
