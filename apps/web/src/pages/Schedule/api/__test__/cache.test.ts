import { afterEach, describe, expect, test } from 'bun:test'

import { hasCachedLessons, readCachedLessons } from '../useScheduleData.tsx'

const installStorage = (values: Record<string, string>) => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (key: string) => values[key] ?? null,
      setItem: (key: string, value: string) => {
        values[key] = value
      },
      removeItem: (key: string) => {
        delete values[key]
      }
    }
  })
}

afterEach(() => {
  installStorage({})
})

describe('schedule cache', () => {
  test('нет кеша → false / null', () => {
    installStorage({})
    expect(hasCachedLessons()).toBe(false)
    expect(readCachedLessons()).toBeNull()
  })

  test('пустой массив → нет кеша', () => {
    installStorage({ savedLessons: '[]' })
    expect(hasCachedLessons()).toBe(false)
    expect(readCachedLessons()).toEqual([])
  })

  test('сохранённые дни → кеш доступен', () => {
    const days = [{ date: '2024-01-01', lessons: [] }]
    installStorage({ savedLessons: JSON.stringify(days) })
    expect(hasCachedLessons()).toBe(true)
    expect(readCachedLessons()).toEqual(days as never)
  })

  test('битый JSON → безопасно, без кеша', () => {
    installStorage({ savedLessons: '{oops' })
    expect(hasCachedLessons()).toBe(false)
    expect(readCachedLessons()).toBeNull()
  })
})
