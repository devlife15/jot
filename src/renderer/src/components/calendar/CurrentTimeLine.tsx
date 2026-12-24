import { useEffect, useState } from 'react'

export const HOUR_HEIGHT = 64

interface CurrentTimeLineProps {
  hourHeight?: number
}

export function CurrentTimeLine({
  hourHeight = HOUR_HEIGHT
}: CurrentTimeLineProps): React.JSX.Element {
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  })

  useEffect(() => {
    const update = (): void => {
      const now = new Date()
      setNowMinutes(now.getHours() * 60 + now.getMinutes())
    }
    const interval = setInterval(update, 30_000)
    return () => clearInterval(interval)
  }, [])

  const top = (nowMinutes / 60) * hourHeight

  return (
    <div
      className="pointer-events-none absolute left-0 right-0 z-30 flex items-center"
      style={{ top: `${top}px`, transform: 'translateY(-50%)' }}
    >
      <span
        className="w-2.5 h-2.5 rounded-full -ml-[5px] shrink-0"
        style={{
          backgroundColor: 'var(--accent-coral)',
          boxShadow: '0 0 0 2px var(--bg-canvas)'
        }}
      />
      <div
        className="flex-1 h-[2px]"
        style={{
          backgroundColor: 'var(--accent-coral)'
        }}
      />
    </div>
  )
}
