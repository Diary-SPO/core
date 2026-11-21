export type PromoAction = 'disableAds'

export interface PromoCode {
  code: string
  action: PromoAction
}

export const PROMO_CODES: readonly PromoCode[] = [
  { code: 'yulia06', action: 'disableAds' }
]

const STORAGE_KEY = 'diaryPromoCodes'
export const ENTERED_PROMO_CODES_EVENT = 'diary-entered-promo-codes-change'

const normalize = (value: string): string =>
  value.trim().toLocaleUpperCase('ru-RU')

export const getEnteredPromoCodes = (): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

export type EnterPromoResult = 'ok' | 'invalid' | 'duplicate'

export const enterPromoCode = (value: string): EnterPromoResult => {
  const code = normalize(value)
  if (!PROMO_CODES.some((promo) => promo.code === code)) return 'invalid'
  const entered = getEnteredPromoCodes()
  if (entered.includes(code)) return 'duplicate'
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...entered, code]))
  } catch {}
  window.dispatchEvent(new CustomEvent(ENTERED_PROMO_CODES_EVENT))
  return 'ok'
}

export const hasPromoAction = (action: PromoAction): boolean => {
  const entered = getEnteredPromoCodes()
  return PROMO_CODES.some(
    (promo) => promo.action === action && entered.includes(promo.code)
  )
}
