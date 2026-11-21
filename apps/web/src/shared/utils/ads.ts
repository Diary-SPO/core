import type { AdsMode } from '../api/runtime/types'
import { hasPromoAction } from './promoCodes'

export const ADS_MODE_KEY = 'diaryAdsMode'
export const ADS_CONFIG_EVENT = 'diary-ads-config-change'

export const getAdsMode = (): AdsMode => {
  try {
    return localStorage.getItem(ADS_MODE_KEY) === 'banner'
      ? 'banner'
      : 'appOpen'
  } catch {
    return 'appOpen'
  }
}

export const setAdsMode = (mode: AdsMode): void => {
  try {
    localStorage.setItem(ADS_MODE_KEY, mode)
  } catch {}
  window.dispatchEvent(new CustomEvent(ADS_CONFIG_EVENT))
}

export const isAdsDisabledByPromo = (): boolean => hasPromoAction('disableAds')

export const ADS_MODE_LABELS: Record<AdsMode, string> = {
  appOpen: 'Раз в 12 часов при открытии',
  banner: 'Верхний баннер всегда'
}
