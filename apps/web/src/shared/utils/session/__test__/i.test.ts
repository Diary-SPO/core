import { beforeEach, describe, expect, test } from 'bun:test'

import {
  clearAuthData,
  DIARY_REQUEST_FAILED_EVENT,
  emitRequestFailed,
  hasAuthData
} from '../index.ts'

const installFakeStorage = (seed: Record<string, string> = {}) => {
  const values = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value)
      },
      removeItem: (key: string) => {
        values.delete(key)
      }
    }
  })
  return values
}

describe('emitRequestFailed', () => {
  test('userInitiated по умолчанию false, пробрасывается в событие', () => {
    if (typeof window === 'undefined') return // в node-окружении нет событий
    const events: unknown[] = []
    const listener = (e: Event) => events.push((e as CustomEvent).detail)
    window.addEventListener(DIARY_REQUEST_FAILED_EVENT, listener)
    try {
      emitRequestFailed(503, 'down')
      emitRequestFailed(0, null, { userInitiated: true })
    } finally {
      window.removeEventListener(DIARY_REQUEST_FAILED_EVENT, listener)
    }
    expect(events).toEqual([
      { status: 503, message: 'down', userInitiated: false },
      { status: 0, message: null, userInitiated: true }
    ])
  })
})

describe('session storage', () => {
  beforeEach(() => {
    installFakeStorage({
      id: '7',
      token: 'direct-session',
      data: '{}',
      directDiaryCookies: 'UID=1',
      diaryUrl: 'https://poo.tomedu.ru',
      themePreference: 'dark'
    })
  })

  test('сносит только авторизацию, регион и настройки целы', () => {
    expect(hasAuthData()).toBe(true)
    clearAuthData()
    expect(hasAuthData()).toBe(false)
    expect(localStorage.getItem('diaryUrl')).toBe('https://poo.tomedu.ru')
    expect(localStorage.getItem('themePreference')).toBe('dark')
  })
})
