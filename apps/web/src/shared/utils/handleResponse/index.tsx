import { Icon28ErrorCircleOutline } from '@vkontakte/icons'
import { VKUI_RED } from '../../config'
import type { SnackbarData } from '../../hooks'
import { HTTP_STATUSES } from '../../types.ts'
import { isApiError } from '../isApiError'
import { emitRequestFailed, hasAuthData } from '../session'

/**
 * Функция 'handleResponse' обрабатывает различные негативные сценарии ответа после запроса.
 * Принимает response и выполняет соответствующие коллбэки в зависимости от полученного ответа.
 */

const errorIcon = <Icon28ErrorCircleOutline fill={VKUI_RED} />

const readErrorMessage = (response: {
  error?: { value?: unknown } | null
}): string | null => {
  const value = response.error?.value
  if (value instanceof Error) return value.message
  if (typeof value === 'string') return value
  return null
}

export const handleResponse = <T extends object>(
  /** Ответ от сервера **/
  response: T,
  /** Функция, вызываемая при ошибке **/
  errorCallback?: () => void,
  /** Функция, вызываемая достижении rate limit **/
  limitExceededCallback?: () => void,
  /** Функция, вызываемая для отмены загрузки **/
  loadingCallback?: (isLoading: boolean) => void,
  /** Функция, вызываемая для создания снекбара **/
  showSnackbar?: (snackbarData: SnackbarData) => void,
  /** Надо ли вызывать errorCallback при 520 ошибке **/
  shouldCallErrorIfFatal = true,
  /** Надо ли вызывать errorCallback при 401 ошибке **/
  shouldCallErrorIfUnauth = false,
  /** Ошибка следствие явного действия пользователя (pull-to-refresh), а не тихого обновления **/
  userInitiated = false
): T | undefined => {
  // console.log('%c[handleResponse]', 'color: green', response)

  if (!response) {
    // После выхода залетевшие ответы молча гасим.
    if (hasAuthData()) {
      emitRequestFailed(0, 'Пустой ответ запроса внутри приложения', {
        userInitiated
      })
      showSnackbar?.({
        before: errorIcon,
        title: 'Дневник не ответил',
        subtitle: 'Попробуйте ещё раз'
      })
    }
    loadingCallback?.(false)
    return
  }

  /**
   * Если нам пришел ответ от сервера с ошибкой
   *
   * P.S. В "хорошем" ответе нет поля error, а только нужные данные
   */
  if (!isApiError(response)) {
    loadingCallback?.(false)
    return response
  }

  console.log('%c[handleResponse]', 'color: violet', response.status)
  const message = readErrorMessage(response)

  switch (response.status) {
    case HTTP_STATUSES.RATE_LIMIT:
      limitExceededCallback?.()
      break
    case HTTP_STATUSES.UNAUTHORIZED:
      if (shouldCallErrorIfUnauth) {
        errorCallback?.()
        break
      }

      // Сессию разбирает SessionGuardian, тут только уведомляем.
      if (hasAuthData()) {
        emitRequestFailed(response.status, message, { userInitiated })
        showSnackbar?.({
          before: errorIcon,
          title: 'Нужно войти заново',
          subtitle: 'Перезайдите в аккаунт'
        })
      }
      break
    case HTTP_STATUSES.TEAPOT: {
      if (shouldCallErrorIfFatal) {
        errorCallback?.()
      }

      if (hasAuthData()) {
        emitRequestFailed(response.status, message, { userInitiated })
        showSnackbar?.({
          before: errorIcon,
          title: 'Дневник отклонил запрос',
          subtitle: 'Попробуйте позже'
        })
      }
      break
    }
    default: {
      // 429 и прочие - тихо, у них свой UX.
      if (response.status >= 500)
        emitRequestFailed(response.status, message, { userInitiated })
      errorCallback?.()
      break
    }
  }

  loadingCallback?.(false)
}
