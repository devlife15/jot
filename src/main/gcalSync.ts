import { app, BrowserWindow, net } from 'electron'
import { copyFileSync, existsSync, readFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { auth, calendar, type calendar_v3 } from '@googleapis/calendar'
import { addDaysToDateKey } from '@shared/recurrence'
import type {
  GCalImportKeyResult,
  GCalSyncState,
  GCalSyncStatus,
  GCalTestResult,
  Task
} from '@shared/types'
import {
  applyRemoteGCalAllDayUpdateToTask,
  applyRemoteGCalUpdateToTask,
  clearAllExternalGCalEvents,
  clearGCalOutbox,
  countGCalOutbox,
  deleteExternalGCalEvent,
  deleteGCalOutboxItem,
  enqueueGCalOutbox,
  getAllSettings,
  getTaskByGoogleEventId,
  getTaskById,
  listGCalOutbox,
  listScheduledUnsyncedLocalTasks,
  pruneStaleExternalGCalEvents,
  setSetting,
  setTaskGoogleEventId,
  unscheduleTaskFromRemoteDelete,
  upsertExternalGCalEvent
} from './db'

const POLL_INTERVAL_MS = 45_000
const FOCUS_THROTTLE_MS = 10_000
const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar']

interface ServiceAccountJson {
  type?: string
  client_email?: string
  private_key?: string
}

let cachedClient: calendar_v3.Calendar | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let isSyncing = false
let lastSyncedAt: string | null = null
let lastError: string | null = null
let lastFocusSyncTs = 0

function getKeyFilePath(): string {
  return join(app.getPath('userData'), 'gcal-key.json')
}

function readServiceAccountCredentials(): ServiceAccountJson | null {
  const keyPath = getKeyFilePath()
  if (!existsSync(keyPath)) return null
  try {
    const raw = JSON.parse(readFileSync(keyPath, 'utf-8')) as ServiceAccountJson
    if (raw.client_email && raw.private_key) {
      return raw
    }
    return null
  } catch {
    return null
  }
}

function readServiceAccountInfo(): { hasKeyFile: boolean; email: string | null } {
  const creds = readServiceAccountCredentials()
  if (creds?.client_email) {
    return { hasKeyFile: true, email: creds.client_email }
  }
  return { hasKeyFile: false, email: null }
}

function invalidateClient(): void {
  cachedClient = null
}

function getCalendarClient(): calendar_v3.Calendar | null {
  if (cachedClient) return cachedClient
  const creds = readServiceAccountCredentials()
  if (!creds?.client_email || !creds.private_key) return null

  const jwtClient = new auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: CALENDAR_SCOPES
  })
  cachedClient = calendar({ version: 'v3', auth: jwtClient })
  return cachedClient
}

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null
  const e = err as { code?: number | string; status?: number; response?: { status?: number } }
  if (typeof e.response?.status === 'number') return e.response.status
  if (typeof e.status === 'number') return e.status
  if (typeof e.code === 'number') return e.code
  return null
}

function extractErrorMessage(err: unknown): string {
  if (!err) return 'Unknown error'
  if (typeof err === 'string') return err
  if (err instanceof Error) {
    const gaxios = err as Error & { response?: { data?: { error?: { message?: string } } } }
    const apiMsg = gaxios.response?.data?.error?.message
    if (apiMsg) return apiMsg
    return err.message
  }
  return 'Google Calendar request failed'
}

function formatLocalDateKey(iso: string): string {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function computeDurationMinutes(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime()
  return Math.max(15, Math.round(ms / 60_000))
}

function stripDonePrefix(summary: string): string {
  return summary.replace(/^✓\s+/, '').trim()
}

function buildEventSummary(task: Task): string {
  return task.status === 'done' ? `✓ ${task.title}` : task.title
}

export function getGCalSyncStatus(): GCalSyncStatus {
  const settings = getAllSettings()
  const { hasKeyFile, email } = readServiceAccountInfo()
  const pendingCount = countGCalOutbox()

  let effectiveState: GCalSyncState
  if (!settings.gcal_enabled || !hasKeyFile || !settings.gcal_calendar_id.trim()) {
    effectiveState = 'disabled'
  } else if (isSyncing) {
    effectiveState = 'syncing'
  } else if (!net.isOnline()) {
    effectiveState = 'offline'
  } else if (lastError) {
    effectiveState = 'error'
  } else if (lastSyncedAt) {
    effectiveState = 'synced'
  } else {
    effectiveState = 'idle'
  }

  return {
    state: effectiveState,
    lastSyncedAt,
    lastError,
    pendingCount,
    hasKeyFile,
    serviceAccountEmail: email
  }
}

function broadcastStatus(): void {
  const status = getGCalSyncStatus()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('gcal:status', status)
    }
  }
}

function broadcastTasksChanged(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('tasks:changed')
    }
  }
}

export function importServiceAccountKey(sourcePath: string): GCalImportKeyResult {
  try {
    const rawText = readFileSync(sourcePath, 'utf-8')
    const parsed = JSON.parse(rawText) as ServiceAccountJson
    if (parsed.type !== 'service_account' || !parsed.client_email || !parsed.private_key) {
      return {
        ok: false,
        error:
          'Invalid key file. Please select a Google Cloud Service Account JSON key containing client_email and private_key.'
      }
    }

    const destPath = getKeyFilePath()
    copyFileSync(sourcePath, destPath)
    invalidateClient()
    lastError = null
    broadcastStatus()

    return {
      ok: true,
      email: parsed.client_email
    }
  } catch (err) {
    return {
      ok: false,
      error: `Failed to read JSON key file: ${extractErrorMessage(err)}`
    }
  }
}

export function removeServiceAccountKey(): GCalSyncStatus {
  const keyPath = getKeyFilePath()
  if (existsSync(keyPath)) {
    try {
      unlinkSync(keyPath)
    } catch {
      // ignore unlink failures
    }
  }
  invalidateClient()
  setSetting('gcal_enabled', 'false')
  setSetting('gcal_sync_token', '')
  clearGCalOutbox()
  lastError = null
  lastSyncedAt = null
  stopGCalPoller()
  broadcastStatus()
  return getGCalSyncStatus()
}

export async function testGCalConnection(calendarIdOverride?: string): Promise<GCalTestResult> {
  const settings = getAllSettings()
  const calendarId = (calendarIdOverride ?? settings.gcal_calendar_id).trim()
  const { hasKeyFile, email } = readServiceAccountInfo()

  if (!hasKeyFile) {
    return { ok: false, error: 'Please import your Service Account JSON key first.' }
  }
  if (!calendarId) {
    return { ok: false, error: 'Please enter a Google Calendar ID (e.g. your Gmail address).' }
  }
  if (!net.isOnline()) {
    return { ok: false, error: 'You appear to be offline.' }
  }

  const client = getCalendarClient()
  if (!client) {
    return { ok: false, error: 'Unable to initialize Google Calendar client.' }
  }

  try {
    const res = await client.calendars.get({ calendarId })
    return {
      ok: true,
      summary: res.data.summary ?? calendarId
    }
  } catch (err) {
    const status = extractHttpStatus(err)
    if (status === 404 || status === 403) {
      return {
        ok: false,
        error: `Calendar not accessible (${status}). Make sure you shared "${calendarId}" with ${email ?? 'your Service Account'} with "Make changes to events" permission.`
      }
    }
    return { ok: false, error: extractErrorMessage(err) }
  }
}

function isTimedTask(task: Task): boolean {
  return Boolean(task.scheduled_start && task.scheduled_end)
}

function isMultiDayAllDayTask(task: Task): boolean {
  return Boolean(
    !task.scheduled_start &&
    !task.scheduled_end &&
    task.due_date &&
    task.end_date &&
    task.end_date > task.due_date
  )
}

function isGCalSyncableTask(task: Task): boolean {
  return !task.is_external_gcal && (isTimedTask(task) || isMultiDayAllDayTask(task))
}

async function upsertSingleTaskToGoogle(
  client: calendar_v3.Calendar,
  calendarId: string,
  task: Task,
  forceRecreate = false
): Promise<void> {
  if (!isGCalSyncableTask(task)) return

  const timed = isTimedTask(task)
  const requestBody: calendar_v3.Schema$Event = timed
    ? {
        summary: buildEventSummary(task),
        start: { dateTime: task.scheduled_start! },
        end: { dateTime: task.scheduled_end! },
        extendedProperties: {
          private: {
            jotTaskId: task.id
          }
        }
      }
    : {
        summary: buildEventSummary(task),
        start: { date: task.due_date! },
        end: { date: addDaysToDateKey(task.end_date!, 1) },
        extendedProperties: {
          private: {
            jotTaskId: task.id
          }
        }
      }

  if (task.google_event_id && forceRecreate) {
    await deleteSingleEventFromGoogle(client, calendarId, task.google_event_id)
  } else if (task.google_event_id) {
    try {
      await client.events.patch({
        calendarId,
        eventId: task.google_event_id,
        requestBody
      })
      return
    } catch (err) {
      const status = extractHttpStatus(err)
      // If event was deleted remotely (404/410) or type switched timed<->all-day (400), recreate cleanly
      if (status === 400) {
        await deleteSingleEventFromGoogle(client, calendarId, task.google_event_id)
      } else if (status !== 404 && status !== 410) {
        throw err
      }
    }
  }

  const inserted = await client.events.insert({
    calendarId,
    requestBody
  })

  if (inserted.data.id) {
    setTaskGoogleEventId(task.id, inserted.data.id)
    broadcastTasksChanged()
  }
}

async function deleteSingleEventFromGoogle(
  client: calendar_v3.Calendar,
  calendarId: string,
  googleEventId: string
): Promise<void> {
  try {
    await client.events.delete({
      calendarId,
      eventId: googleEventId
    })
  } catch (err) {
    const status = extractHttpStatus(err)
    // Already deleted remotely is not an error
    if (status === 404 || status === 410) return
    throw err
  }
}

export async function pushTaskChangeToGCal(prevTask: Task | null, nextTask: Task): Promise<void> {
  if (nextTask.is_external_gcal) return

  const settings = getAllSettings()
  const { hasKeyFile } = readServiceAccountInfo()
  const calendarId = settings.gcal_calendar_id.trim()
  if (!settings.gcal_enabled || !hasKeyFile || !calendarId) return

  const isSyncable = isGCalSyncableTask(nextTask)
  const hadGoogleEvent = Boolean(prevTask?.google_event_id || nextTask.google_event_id)
  const existingEventId = nextTask.google_event_id ?? prevTask?.google_event_id ?? null

  if (!isSyncable && !hadGoogleEvent) return

  // Case 1: Unscheduled / converted back to single-day -> delete Google event
  if (!isSyncable && existingEventId) {
    setTaskGoogleEventId(nextTask.id, null)
    broadcastTasksChanged()

    if (!net.isOnline()) {
      enqueueGCalOutbox({ taskId: null, action: 'delete', googleEventId: existingEventId })
      broadcastStatus()
      return
    }

    const client = getCalendarClient()
    if (!client) return
    try {
      await deleteSingleEventFromGoogle(client, calendarId, existingEventId)
      lastError = null
      broadcastStatus()
    } catch (err) {
      enqueueGCalOutbox({ taskId: null, action: 'delete', googleEventId: existingEventId })
      lastError = extractErrorMessage(err)
      broadcastStatus()
    }
    return
  }

  // Case 2: Task is timed or multi-day -> insert or patch Google event
  if (isSyncable) {
    const modeChanged =
      Boolean(prevTask && existingEventId) && isTimedTask(prevTask!) !== isTimedTask(nextTask)

    if (!net.isOnline()) {
      enqueueGCalOutbox({
        taskId: nextTask.id,
        action: 'upsert',
        googleEventId: nextTask.google_event_id
      })
      broadcastStatus()
      return
    }

    const client = getCalendarClient()
    if (!client) return
    try {
      await upsertSingleTaskToGoogle(client, calendarId, nextTask, modeChanged)
      lastError = null
      broadcastStatus()
    } catch (err) {
      enqueueGCalOutbox({
        taskId: nextTask.id,
        action: 'upsert',
        googleEventId: nextTask.google_event_id
      })
      lastError = extractErrorMessage(err)
      broadcastStatus()
    }
  }
}

export async function pushTaskDeleteToGCal(deletedTask: Task): Promise<void> {
  if (deletedTask.is_external_gcal || !deletedTask.google_event_id) return

  const settings = getAllSettings()
  const { hasKeyFile } = readServiceAccountInfo()
  const calendarId = settings.gcal_calendar_id.trim()
  if (!settings.gcal_enabled || !hasKeyFile || !calendarId) return

  if (!net.isOnline()) {
    enqueueGCalOutbox({
      taskId: null,
      action: 'delete',
      googleEventId: deletedTask.google_event_id
    })
    broadcastStatus()
    return
  }

  const client = getCalendarClient()
  if (!client) return
  try {
    await deleteSingleEventFromGoogle(client, calendarId, deletedTask.google_event_id)
    lastError = null
    broadcastStatus()
  } catch (err) {
    enqueueGCalOutbox({
      taskId: null,
      action: 'delete',
      googleEventId: deletedTask.google_event_id
    })
    lastError = extractErrorMessage(err)
    broadcastStatus()
  }
}

async function flushOutbox(client: calendar_v3.Calendar, calendarId: string): Promise<void> {
  const items = listGCalOutbox()
  for (const item of items) {
    if (item.action === 'delete' && item.google_event_id) {
      await deleteSingleEventFromGoogle(client, calendarId, item.google_event_id)
      deleteGCalOutboxItem(item.id)
    } else if (item.action === 'upsert' && item.task_id) {
      const task = getTaskById(item.task_id)
      if (!task || !isGCalSyncableTask(task)) {
        deleteGCalOutboxItem(item.id)
        continue
      }
      await upsertSingleTaskToGoogle(client, calendarId, task)
      deleteGCalOutboxItem(item.id)
    } else {
      deleteGCalOutboxItem(item.id)
    }
  }
}

function applyInboundEvents(
  events: calendar_v3.Schema$Event[],
  isFullSync: boolean
): { mutated: boolean; needsFullResync: boolean } {
  let mutated = false
  let needsFullResync = false
  const activeExternalIds = new Set<string>()

  for (const ev of events) {
    if (!ev.id) continue

    const jotTaskId = ev.extendedProperties?.private?.jotTaskId ?? null
    const matchedByEventId = getTaskByGoogleEventId(ev.id)
    const matchedByProp = jotTaskId ? getTaskById(jotTaskId) : null
    const existingTask = matchedByEventId ?? matchedByProp

    if (ev.status === 'cancelled') {
      // Remove exact external event OR any expanded recurring instances (<seriesId>_*)
      if (deleteExternalGCalEvent(ev.id) > 0) {
        mutated = true
      }
      if (
        existingTask &&
        !existingTask.is_external_gcal &&
        (existingTask.scheduled_start || existingTask.end_date || existingTask.google_event_id)
      ) {
        unscheduleTaskFromRemoteDelete(existingTask.id)
        mutated = true
      }
      continue
    }

    // Incremental sync returns unexpanded recurring masters; trigger a full window reconcile
    if (!isFullSync && Array.isArray(ev.recurrence) && ev.recurrence.length > 0) {
      needsFullResync = true
      continue
    }

    // Handle all-day spanning events synced from Jot local multi-day tasks
    if (ev.start?.date && ev.end?.date) {
      if (existingTask && !existingTask.is_external_gcal) {
        const rawTitle = (ev.summary ?? '').trim() || existingTask.title
        const cleanTitle = stripDonePrefix(rawTitle) || existingTask.title
        const inclusiveEnd = addDaysToDateKey(ev.end.date, -1)
        const nextEndDate = inclusiveEnd > ev.start.date ? inclusiveEnd : null
        const changed =
          existingTask.title !== cleanTitle ||
          existingTask.due_date !== ev.start.date ||
          existingTask.end_date !== nextEndDate ||
          existingTask.scheduled_start !== null ||
          existingTask.google_event_id !== ev.id

        if (changed) {
          applyRemoteGCalAllDayUpdateToTask(existingTask.id, {
            title: cleanTitle,
            dueDate: ev.start.date,
            endDate: nextEndDate,
            googleEventId: ev.id
          })
          mutated = true
        }
      }
      continue
    }

    // Only place timed events (with dateTime) onto the hourly time-blocking grid
    const startIso = ev.start?.dateTime
    const endIso = ev.end?.dateTime
    if (!startIso || !endIso) continue

    const normalizedStart = new Date(startIso).toISOString()
    const normalizedEnd = new Date(endIso).toISOString()
    const durationMin = computeDurationMinutes(normalizedStart, normalizedEnd)
    const dueDate = formatLocalDateKey(normalizedStart)
    const rawTitle = (ev.summary ?? '').trim() || '(Untitled event)'

    if (existingTask && !existingTask.is_external_gcal) {
      const cleanTitle = stripDonePrefix(rawTitle) || existingTask.title
      const changed =
        existingTask.title !== cleanTitle ||
        existingTask.scheduled_start !== normalizedStart ||
        existingTask.scheduled_end !== normalizedEnd ||
        existingTask.google_event_id !== ev.id

      if (changed) {
        applyRemoteGCalUpdateToTask(existingTask.id, {
          title: cleanTitle,
          startIso: normalizedStart,
          endIso: normalizedEnd,
          durationMin,
          dueDate,
          googleEventId: ev.id
        })
        mutated = true
      }
    } else {
      activeExternalIds.add(ev.id)
      upsertExternalGCalEvent({
        googleEventId: ev.id,
        title: rawTitle,
        startIso: normalizedStart,
        endIso: normalizedEnd,
        durationMin,
        dueDate
      })
      mutated = true
    }
  }

  if (isFullSync && pruneStaleExternalGCalEvents(activeExternalIds) > 0) {
    mutated = true
  }

  return { mutated, needsFullResync }
}

async function fetchEventsIncrementalOrFull(
  client: calendar_v3.Calendar,
  calendarId: string,
  syncToken: string
): Promise<{ events: calendar_v3.Schema$Event[]; nextSyncToken: string | null }> {
  const collected: calendar_v3.Schema$Event[] = []
  let pageToken: string | undefined = undefined
  let nextSyncToken: string | null = null

  const isIncremental = Boolean(syncToken)
  const now = Date.now()
  const timeMin = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString()
  const timeMax = new Date(now + 90 * 24 * 60 * 60 * 1000).toISOString()

  do {
    const params: calendar_v3.Params$Resource$Events$List = isIncremental
      ? {
          calendarId,
          syncToken,
          showDeleted: true,
          pageToken
        }
      : {
          calendarId,
          timeMin,
          timeMax,
          singleEvents: true,
          showDeleted: true,
          pageToken
        }

    const res = await client.events.list(params)
    if (res.data.items) {
      collected.push(...res.data.items)
    }
    pageToken = res.data.nextPageToken ?? undefined
    if (res.data.nextSyncToken) {
      nextSyncToken = res.data.nextSyncToken
    }
  } while (pageToken)

  return { events: collected, nextSyncToken }
}

export async function syncNow(): Promise<GCalSyncStatus> {
  const settings = getAllSettings()
  const { hasKeyFile } = readServiceAccountInfo()
  const calendarId = settings.gcal_calendar_id.trim()

  if (!settings.gcal_enabled || !hasKeyFile || !calendarId) {
    broadcastStatus()
    return getGCalSyncStatus()
  }

  if (!net.isOnline()) {
    broadcastStatus()
    return getGCalSyncStatus()
  }

  if (isSyncing) {
    return getGCalSyncStatus()
  }

  const client = getCalendarClient()
  if (!client) {
    lastError = 'Google Calendar client unavailable.'
    broadcastStatus()
    return getGCalSyncStatus()
  }

  isSyncing = true
  broadcastStatus()

  try {
    // 1. Flush offline outbound mutations
    await flushOutbox(client, calendarId)

    // 2. On first sync (no syncToken), push any already-scheduled local tasks
    const isInitialSync = !settings.gcal_sync_token
    if (isInitialSync) {
      const unsynced = listScheduledUnsyncedLocalTasks()
      for (const task of unsynced) {
        await upsertSingleTaskToGoogle(client, calendarId, task)
      }
    }

    // 3. Pull inbound events (incremental via syncToken, with HTTP 410 full recovery)
    let isFullSync = isInitialSync
    let result: { events: calendar_v3.Schema$Event[]; nextSyncToken: string | null }
    try {
      result = await fetchEventsIncrementalOrFull(client, calendarId, settings.gcal_sync_token)
    } catch (err) {
      if (extractHttpStatus(err) === 410) {
        // Expired syncToken -> clear and perform clean full sync (-30d to +90d)
        setSetting('gcal_sync_token', '')
        isFullSync = true
        result = await fetchEventsIncrementalOrFull(client, calendarId, '')
      } else {
        throw err
      }
    }

    const applied = applyInboundEvents(result.events, isFullSync)
    let didMutate = applied.mutated

    if (applied.needsFullResync) {
      setSetting('gcal_sync_token', '')
      const fullResult = await fetchEventsIncrementalOrFull(client, calendarId, '')
      const fullApplied = applyInboundEvents(fullResult.events, true)
      didMutate = didMutate || fullApplied.mutated
      if (fullResult.nextSyncToken) {
        result.nextSyncToken = fullResult.nextSyncToken
      }
    }

    if (result.nextSyncToken) {
      setSetting('gcal_sync_token', result.nextSyncToken)
    }

    lastSyncedAt = new Date().toISOString()
    lastError = null

    if (didMutate) {
      broadcastTasksChanged()
    }
  } catch (err) {
    lastError = extractErrorMessage(err)
  } finally {
    isSyncing = false
    broadcastStatus()
  }

  return getGCalSyncStatus()
}

export async function fullResyncNow(): Promise<GCalSyncStatus> {
  clearAllExternalGCalEvents()
  setSetting('gcal_sync_token', '')
  broadcastTasksChanged()
  return syncNow()
}

export function startGCalPoller(): void {
  stopGCalPoller()
  const settings = getAllSettings()
  const { hasKeyFile } = readServiceAccountInfo()
  if (!settings.gcal_enabled || !hasKeyFile || !settings.gcal_calendar_id.trim()) {
    broadcastStatus()
    return
  }

  // Trigger an initial sync promptly, then poll every 45s
  void syncNow()
  pollTimer = setInterval(() => {
    void syncNow()
  }, POLL_INTERVAL_MS)
}

export function stopGCalPoller(): void {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

export function triggerFocusSync(): void {
  const settings = getAllSettings()
  if (!settings.gcal_enabled) return
  const now = Date.now()
  if (now - lastFocusSyncTs < FOCUS_THROTTLE_MS) return
  lastFocusSyncTs = now
  void syncNow()
}

export function handleGCalSettingChange(key: string): void {
  if (key === 'gcal_calendar_id') {
    // Calendar changed -> reset syncToken so next sync does a clean full sync
    setSetting('gcal_sync_token', '')
    clearGCalOutbox()
  }
  if (key === 'gcal_enabled' || key === 'gcal_calendar_id') {
    lastError = null
    startGCalPoller()
    broadcastStatus()
  }
}
