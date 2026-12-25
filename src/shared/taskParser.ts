import type { TaskCategory } from './types'

export interface ParsedQuickTask {
  title: string
  duration_min: number | null
  tag: string | null
  category: TaskCategory | null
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

export function parseQuickTaskInput(raw: string): ParsedQuickTask {
  let text = raw.trim()
  let duration_min: number | null = null
  let tag: string | null = null
  let category: TaskCategory | null = null

  const tagMatch = text.match(/(?:^|\s)#([a-zA-Z0-9_-]+)/)
  if (tagMatch) {
    tag = tagMatch[1].toLowerCase()
    category = TAG_CATEGORY_MAP[tag] ?? 'mint'
    text = text.replace(tagMatch[0], ' ').trim()
  }

  const comboDuration = text.match(/(?:^|\s)(\d+)h(\d+)m(?=\s|$)/i)
  if (comboDuration) {
    const hours = parseInt(comboDuration[1], 10)
    const mins = parseInt(comboDuration[2], 10)
    duration_min = Math.max(15, hours * 60 + mins)
    text = text.replace(comboDuration[0], ' ').trim()
  } else {
    const hourMatch = text.match(/(?:^|\s)(\d+(?:\.\d+)?)h(?=\s|$)/i)
    if (hourMatch) {
      duration_min = Math.max(15, Math.round(parseFloat(hourMatch[1]) * 60))
      text = text.replace(hourMatch[0], ' ').trim()
    } else {
      const minMatch = text.match(/(?:^|\s)(\d+)(?:m|min)(?=\s|$)/i)
      if (minMatch) {
        duration_min = Math.max(15, parseInt(minMatch[1], 10))
        text = text.replace(minMatch[0], ' ').trim()
      }
    }
  }

  const cleanedTitle = text.replace(/\s+/g, ' ').trim()

  return {
    title: cleanedTitle || raw.trim(),
    duration_min,
    tag,
    category
  }
}
