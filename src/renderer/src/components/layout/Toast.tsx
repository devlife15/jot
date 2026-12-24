import { useJotStore } from '@renderer/store/useJotStore'

export function Toast(): React.JSX.Element | null {
  const message = useJotStore((s) => s.toastMessage)
  if (!message) return null

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] pointer-events-none">
      <div
        className="px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-ghost)'
        }}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: 'var(--accent-coral)' }}
        />
        {message}
      </div>
    </div>
  )
}
