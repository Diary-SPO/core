import type { Day, Nullable } from '@diary-spo/shared'
import { useState } from 'react'
import { handleResponse, isApiError } from '../../../shared'
import { getUserLessons } from '../../../shared/api'
import { useRateLimitExceeded, useSnackbar } from '../../../shared/hooks'

export interface GetLessonsOptions {
  /** Явное действие пользователя (pull-to-refresh): при ошибке показываем проверку подключения. */
  userInitiated?: boolean
  /** Тихое фоновое обновление при открытии: не показываем загрузку и не прячем кеш. */
  silent?: boolean
}

/** Есть ли сохранённый кеш расписания, который можно показать вместо ошибки. */
export const hasCachedLessons = (): boolean => {
  try {
    const raw = localStorage.getItem('savedLessons')
    if (!raw) return false
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0
  } catch {
    return false
  }
}

export const readCachedLessons = (): Day[] | null => {
  try {
    const raw = localStorage.getItem('savedLessons')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Day[]) : null
  } catch {
    return null
  }
}

export const useScheduleData = () => {
  /** Для асинхронных действий **/
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isError, setIsError] = useState<boolean>(false)
  const [rateSnackbar, handleRateLimitExceeded] = useRateLimitExceeded()
  const [lessonsState, setLessons] = useState<Nullable<Day[]>>(null)
  const [snackbar, showSnackbar] = useSnackbar()

  const getActualUserLessons = async (
    start: Date,
    end: Date,
    options?: GetLessonsOptions
  ) => {
    const userInitiated = options?.userInitiated ?? false
    const silent = options?.silent ?? false
    setIsLoading(!silent)
    setIsError(false)

    localStorage.setItem('currentDate', start.toString())

    // Полноэкранную ошибку показываем только если нет кеша или пользователь сам попросил обновить.
    const shouldFullScreenOnError = () => userInitiated || !hasCachedLessons()

    try {
      // @TODO: ??
      const data = await getUserLessons(start, end)

      handleResponse(
        data,
        () => {
          setIsLoading(false)
          // При тихом обновлении/открытии с кешем не прячем контент под полноэкранной ошибкой.
          setIsError(shouldFullScreenOnError())
        },
        handleRateLimitExceeded,
        setIsLoading,
        showSnackbar,
        true,
        false,
        userInitiated
      )

      if (isApiError(data)) {
        return
      }

      setLessons(data.data)
      localStorage.setItem('lastLessonsFetchTime', Date.now().toString())
      localStorage.setItem('savedLessons', JSON.stringify(data.data))
    } catch {
      // Сеть/дневник недоступны: держим текущие данные/кеш, полноэкранная ошибка - только если показать нечего.
      setIsError(shouldFullScreenOnError())
    } finally {
      setIsLoading(false)
    }
  }

  return {
    getActualUserLessons,
    isLoading,
    isError,
    rateSnackbar,
    data: lessonsState,
    snackbar,
    showSnackbar,
    setData: setLessons,
    setIsError
  }
}
