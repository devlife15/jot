import { formatMinutesLabel } from '@renderer/utils/dateUtils'

export const HOUR_HEIGHT = 64

interface CurrentTimeGutterPillProps {
  nowMinutes: number
  hourHeight?: number
}

export function CurrentTimeGutterPill({
  nowMinutes,
  hourHeight = HOUR_HEIGHT
}: CurrentTimeGutterPillProps): React.JSX.Element {
  const top = (nowMinutes / 60) * hourHeight

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-1.5 z-30 flex items-center"
      style={{ top: `${top}px`, transform: 'translateY(-50%)' }}
    >
      <span
        className="px-1.5 py-[2.5px] rounded-full text-[9.5px] font-bold tabular-nums leading-none whitespace-nowrap tracking-[-0.01em]"
        style={{
          backgroundColor: 'var(--accent-coral)',
          color: 'var(--accent-coral-fg)',
          boxShadow: '0 1px 4px var(--accent-coral-soft)'
        }}
      >
        {formatMinutesLabel(nowMinutes)}
      </span>
    </div>
  )
}

interface CurrentTimeLineProps {
  nowMinutes: number
  hourHeight?: number
}

export function CurrentTimeLine({
  nowMinutes,
  hourHeight = HOUR_HEIGHT
}: CurrentTimeLineProps): React.JSX.Element {
  const top = (nowMinutes / 60) * hourHeight

  return (
    <>
      {/* Architectural Diagonal Micro-Hatch over Passed Hours */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 z-[5]"
        style={{
          height: `${top}px`,
          backgroundImage:
            'repeating-linear-gradient(-45deg, transparent 0px, transparent 6px, var(--past-hatch-line) 6px, var(--past-hatch-line) 7px)'
        }}
      />

      {/* Crisp Current-Time Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 z-30"
        style={{
          top: `${top}px`,
          height: '1.5px',
          transform: 'translateY(-50%)',
          backgroundColor: 'var(--accent-coral)'
        }}
      />
    </>
  )
}
