import {
  createGradeSnapshot,
  diffGradeSnapshots,
  formatGradeNotification
} from '@diary-spo/diary-client'
import type { PerformanceCurrent } from '@diary-spo/shared'

import { shouldRunGradeCheck } from './grade-check-schedule.ts'
import { forgetOneMark, parseGradeSnapshot } from './grade-snapshot.ts'
import {
  getRunnerStoredValue,
  type RunnerKeyValueStore
} from './runner-storage.ts'

interface RunnerSettings {
  enabled: boolean
  intervalMinutes: number
}

interface RunnerEventDetails {
  baseUrl?: string
  cookie?: string
  force?: boolean
  settings?: string | null
  studentId?: number
}

interface RunnerGlobal {
  addEventListener(
    event: string,
    callback: (
      resolve: (value?: unknown) => void,
      reject: (error?: unknown) => void,
      details: RunnerEventDetails
    ) => void
  ): void
}

declare const CapacitorKV: RunnerKeyValueStore & {
  remove(key: string): void
  set(key: string, value: string): void
}

declare const CapacitorNotifications: {
  schedule(
    notifications: Array<{
      autoCancel?: boolean
      body: string
      id: number
      scheduleAt: Date
      title: string
    }>
  ): void
}

const runner = globalThis as unknown as RunnerGlobal

const STORAGE = {
  baseUrl: 'gradeBaseUrl',
  cookie: 'gradeCookie',
  lastCheck: 'gradeLastCheck',
  notificationId: 'gradeNotificationId',
  settings: 'gradeSettings',
  snapshot: 'gradeSnapshot',
  studentId: 'gradeStudentId'
} as const

const DEFAULT_SETTINGS: RunnerSettings = {
  enabled: false,
  intervalMinutes: 30
}
const stored = (key: string) => getRunnerStoredValue(CapacitorKV, key)

const parseSettings = (): RunnerSettings => {
  const value = stored(STORAGE.settings)
  if (!value) return DEFAULT_SETTINGS

  try {
    const parsed = JSON.parse(value) as Partial<RunnerSettings>
    return {
      enabled: parsed.enabled === true,
      intervalMinutes: [15, 30, 60, 120].includes(
        Number(parsed.intervalMinutes)
      )
        ? Number(parsed.intervalMinutes)
        : DEFAULT_SETTINGS.intervalMinutes
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

const shouldCheck = (now: Date, settings: RunnerSettings) => {
  const lastCheck = Number(stored(STORAGE.lastCheck) ?? 0)
  return shouldRunGradeCheck(now, lastCheck, settings.intervalMinutes)
}

const nextNotificationId = () => {
  const previous = Number(stored(STORAGE.notificationId) ?? 0)
  const next = previous >= 2_147_483_000 ? 1 : previous + 1
  CapacitorKV.set(STORAGE.notificationId, String(next))
  return next
}

const runGradeCheck = async (force = false) => {
  const settings = parseSettings()
  const now = new Date()
  if (!force && (!settings.enabled || !shouldCheck(now, settings))) return

  const baseUrl = stored(STORAGE.baseUrl)
  const cookie = stored(STORAGE.cookie)
  const studentId = Number(stored(STORAGE.studentId))
  if (!baseUrl || !cookie || !Number.isInteger(studentId) || studentId <= 0) {
    return
  }

  const origin = baseUrl.replace(/\/$/, '')
  const response = await fetch(
    `${origin}/services/reports/current/performance/${studentId}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        // Как в DiaryClient: Wallarm на части регионов режет API без Referer.
        Referer: `${origin}/`,
        Cookie: cookie
      }
    }
  )

  if (!response.ok) {
    if (response.status === 401) CapacitorKV.remove(STORAGE.cookie)
    throw new Error(`Grade check failed with status ${response.status}`)
  }

  const current = createGradeSnapshot(
    (await response.json()) as PerformanceCurrent
  )
  const previousValue = stored(STORAGE.snapshot)
  const previous = parseGradeSnapshot(previousValue)

  if (previousValue && !previous) {
    CapacitorKV.remove(STORAGE.snapshot)
  }

  if (previous) {
    const changes = diffGradeSnapshots(previous, current)
    const notifications = changes.map((change) => {
      const notification = formatGradeNotification(change)
      return {
        ...notification,
        actionTypeId: JSON.stringify({
          t: 'grade',
          day: change.day,
          subjectName: change.subjectName
        }),
        autoCancel: true,
        id: nextNotificationId(),
        scheduleAt: new Date()
      }
    })

    if (notifications.length) {
      CapacitorNotifications.schedule(notifications)
    }
  }

  CapacitorKV.set(STORAGE.snapshot, JSON.stringify(current))
  CapacitorKV.set(STORAGE.lastCheck, String(now.getTime()))
}

runner.addEventListener('gradeCheck', (resolve, reject, details) => {
  runGradeCheck(Boolean(details?.force)).then(resolve).catch(reject)
})

runner.addEventListener('gradeSessionSync', (resolve, reject, details) => {
  try {
    const previousStudentId = stored(STORAGE.studentId)
    if (
      details.studentId &&
      previousStudentId &&
      previousStudentId !== String(details.studentId)
    ) {
      CapacitorKV.remove(STORAGE.lastCheck)
      CapacitorKV.remove(STORAGE.snapshot)
    }
    if (details.baseUrl) CapacitorKV.set(STORAGE.baseUrl, details.baseUrl)
    if (details.cookie) CapacitorKV.set(STORAGE.cookie, details.cookie)
    if (details.studentId) {
      CapacitorKV.set(STORAGE.studentId, String(details.studentId))
    }
    if (details.settings) {
      CapacitorKV.set(STORAGE.settings, details.settings)
    }
    resolve()
  } catch (error) {
    reject(error)
  }
})

runner.addEventListener('gradeSettingsUpdate', (resolve, reject, details) => {
  try {
    if (details.settings) {
      CapacitorKV.set(STORAGE.settings, details.settings)
      const settings = JSON.parse(details.settings) as RunnerSettings
      if (!settings.enabled) {
        CapacitorKV.remove(STORAGE.lastCheck)
        CapacitorKV.remove(STORAGE.snapshot)
      }
    }
    resolve()
  } catch (error) {
    reject(error)
  }
})

runner.addEventListener('gradeSessionClear', (resolve, reject) => {
  try {
    for (const key of Object.values(STORAGE)) CapacitorKV.remove(key)
    resolve()
  } catch (error) {
    reject(error)
  }
})

const snapshotMarkCount = (snapshot: ReturnType<typeof parseGradeSnapshot>) =>
  snapshot
    ? Object.values(snapshot.entries).reduce(
        (total, entry) => total + entry.marks.length,
        0
      )
    : 0

runner.addEventListener('gradeDebugRetestNotification', (resolve, reject) => {
  void (async () => {
    try {
      let previous = parseGradeSnapshot(stored(STORAGE.snapshot))
      if (!previous || snapshotMarkCount(previous) === 0) {
        await runGradeCheck(true)
        previous = parseGradeSnapshot(stored(STORAGE.snapshot))
      }

      if (!previous) {
        resolve({
          forgotten: null,
          reason: stored(STORAGE.cookie) ? 'corrupt' : 'noSession'
        })
        return
      }

      if (snapshotMarkCount(previous) === 0) {
        resolve({
          forgotten: null,
          reason: stored(STORAGE.cookie) ? 'empty' : 'noSession'
        })
        return
      }

      const result = forgetOneMark(previous)
      if (!result) {
        resolve({ forgotten: null, reason: 'empty' })
        return
      }

      CapacitorKV.set(STORAGE.snapshot, JSON.stringify(result.snapshot))
      CapacitorKV.remove(STORAGE.lastCheck)
      await runGradeCheck(true)
      resolve({ forgotten: result.forgotten })
    } catch (error) {
      reject(error)
    }
  })()
})
