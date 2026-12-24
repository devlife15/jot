import type { TaskCategory } from '@shared/types'

export interface ParsedQuickTask {
  title: string
  duration_min: number
  tag: string | null
  category: TaskCategory
}

const TAG_CATEGORY_MAP: Record<string, TaskCategory> = {
  deep: 'mint',
  'deep-work': 'mint',
  work: 'mint',
  focus: 'mint',
  code: 'mint',
  meeting: 'lavender',
  meetings: 'lavender',
  sync: 'lavender',
  call: 'lavender',
  routine: 'lavender',
  personal: 'sky',
  break: 'sky',
  health: 'sky',
  life: 'sky',
  reading: 'sky',
  admin: 'amber',
  errand: 'amber',
  errands: 'amber',
  ops: 'amber',
  finance: 'amber',
  urgent: 'rose',
  deadline: 'rose',
  p0: 'rose',
  asap: 'rose',
  bug: 'rose'
}

/**
 * Parses quick-add text like:
 *   "Write API spec 45m #deep"
 *   "Team sync 1h30m #meeting"
 *   "Fix login bug 1.5h #urgent"
 */
export function parseQuickTaskInput(raw: string): ParsedQuickTask {
  let text = raw.trim()
  let duration_min = 30
  let tag: string | null = null
  let category: TaskCategory = 'mint'

  // Extract #tag (first match)
  const tagMatch = text.match(/(?:^|\s)#([a-zA-Z0-9_-]+)/)
  if (tagMatch) {
    tag = tagMatch[1].toLowerCase()
    category = TAG_CATEGORY_MAP[tag] ?? 'mint'
    text = text.replace(tagMatch[0], ' ').trim()
  }

  // Extract combined duration like 1h30m
  const comboDuration = text.match(/(?:^|\s)(\d+)h(\d+)m(?=\s|$)/i)
  if (comboDuration) {
    const hours = parseInt(comboDuration[1], 10)
    const mins = parseInt(comboDuration[2], 10)
    duration_min = Math.max(15, hours * 60 + mins)
    text = text.replace(comboDuration[0], ' ').trim()
  } else {
    // Extract decimal/integer hours like 1.5h or 2h
    const hourMatch = text.match(/(?:^|\s)(\d+(?:\.\d+)?)h(?=\s|$)/i)
    if (hourMatch) {
      duration_min = Math.max(15, Math.round(parseFloat(hourMatch[1]) * 60))
      text = text.replace(hourMatch[0], ' ').trim()
    } else {
      // Extract minutes like 45m or 25min
      const minMatch = text.match(/(?:^|\s)(\d+)(?:m|min)(?=\s|$)/i)
      if (minMatch) {
        duration_min = Math.max(15, parseInt(minMatch[1], 10))
        text = text.replace(minMatch[0], ' ').trim()
      }
    }
  }

  // Clean extra spaces
  const cleanedTitle = text.replace(/\s+/g, ' ').trim()

  return {
    title: cleanedTitle || raw.trim(),
    duration_min,
    tag,
    category
  }
}
