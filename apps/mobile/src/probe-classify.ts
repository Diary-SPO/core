import type { DiaryProbeOutcome } from '../web/src/shared/api/runtime/types.ts'

/** Текст ответа в строку для поиска по содержимому (HTML/JSON/string). */
const bodyToText = (data: unknown): string => {
  let raw: string
  if (typeof data === 'string') raw = data
  else if (data == null) raw = ''
  else {
    try {
      raw = JSON.stringify(data)
    } catch {
      raw = String(data)
    }
  }
  return raw.toLowerCase()
}

const isDiaryHomePage = (data: unknown): boolean =>
  bodyToText(data).includes('сетевой город')

/**
 * Признаки страницы технических работ / обслуживания. Некоторые региональные
 * порталы отдают такую страницу, при этом дневник фактически недоступен.
 */
const MAINTENANCE_PATTERNS = [
  'технические работы',
  'техническое обслуживание',
  'технические работ',
  'технических работ',
  'проводятся работы',
  'проводится техническое',
  'профилактические работы',
  'профилактических работ',
  'система временно недоступна',
  'сервис временно недоступен',
  'временно недоступн',
  'доступ к системе возобновится',
  'идут технические работы',
  'недоступен в связи с проведением',
  'service unavailable',
  'temporarily unavailable',
  'temporarily offline',
  'under maintenance',
  'maintenance mode',
  'scheduled maintenance'
]

/** Похоже на страницу техработ / обслуживания, а не на рабочий дневник. */
export const looksLikeMaintenance = (data: unknown): boolean => {
  const text = bodyToText(data)
  if (!text) return false
  return MAINTENANCE_PATTERNS.some((pattern) => text.includes(pattern))
}

export const probeStatus = (status: number, ok: boolean): DiaryProbeOutcome => {
  if (status === 0) return 'unreachable'
  if (status === 200) return ok ? 'ok' : 'unexpected'
  if (status === 403 || status === 429 || status === 477) return 'blocked'
  if (status >= 500) return 'maintenance'
  return 'unexpected'
}

export const classifyMainPage = (
  status: number,
  data: unknown
): { main: DiaryProbeOutcome; maintenance: boolean; isDiary: boolean } => {
  // Страница техработ в приоритете: даже если отдана с кодом 200 и
  // упоминает «Сетевой город», дневник фактически недоступен.
  const maintenance = status >= 500 || looksLikeMaintenance(data)
  const isDiary = isDiaryHomePage(data) && !maintenance
  const main: DiaryProbeOutcome = maintenance
    ? 'maintenance'
    : probeStatus(status, isDiary)
  return { main, maintenance, isDiary }
}
