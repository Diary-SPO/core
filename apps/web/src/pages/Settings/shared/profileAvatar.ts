import type { AppIconOption } from '../../../shared/api/runtime/types'
import { appIconPreviews } from '../Appearance/AppIconGrid/previews'

export const PROFILE_AVATAR_STORAGE_KEY = 'profileAvatarId'
export const PROFILE_AVATAR_CHANGE_EVENT = 'diary-profile-avatar-change'

const DEFAULT_AVATAR_ID = 'default'

const NAME_BY_ID: Record<string, string> = {
  default: 'Классическая',
  simka: 'Симка',
  'simka-throne': 'Трон'
}

const optionName = (id: string): string => {
  if (NAME_BY_ID[id]) return NAME_BY_ID[id]
  if (id.startsWith('simka-')) return `Симка ${id.slice(6)}`
  return id
}

export const getProfileAvatarOptions = (): AppIconOption[] =>
  Object.keys(appIconPreviews).map((id) => ({
    id,
    name: optionName(id)
  }))

export const getProfileAvatarId = (): string => {
  try {
    const value = localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY)
    if (value && appIconPreviews[value]) return value
  } catch {
    // localStorage может быть недоступен
  }
  return DEFAULT_AVATAR_ID
}

export const getProfileAvatarSrc = (iconId = getProfileAvatarId()): string =>
  appIconPreviews[iconId] ?? appIconPreviews[DEFAULT_AVATAR_ID]

export const setProfileAvatarId = (iconId: string): string => {
  const next = appIconPreviews[iconId] ? iconId : DEFAULT_AVATAR_ID
  try {
    localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, next)
  } catch {
    // localStorage может быть недоступен
  }
  window.dispatchEvent(
    new CustomEvent<string>(PROFILE_AVATAR_CHANGE_EVENT, { detail: next })
  )
  return next
}
