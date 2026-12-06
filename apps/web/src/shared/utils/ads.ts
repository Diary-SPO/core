import { hasPromoAction } from './promoCodes'

export const isAdsDisabledByPromo = (): boolean => hasPromoAction('disableAds')
