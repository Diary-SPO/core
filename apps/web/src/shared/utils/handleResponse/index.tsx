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
  shouldCallErrorIfUnauth = false
): T | undefined => {
  // console.log('%c[handleResponse]', 'color: green', response)

  if (!response) {
    // После выхода залетевшие ответы молча гасим.
    if (hasAuthData()) {
      emitRequestFailed(0, 'Пустой ответ запроса внутри приложения')
      showSnackbar?.({
        before: errorIcon,
        title: 'Ошибка при попытке сделать запрос',
        subtitle: 'Сообщите нам о проблеме'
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
        emitRequestFailed(response.status, message)
        showSnackbar?.({
          before: errorIcon,
          title: 'Ошибка при попытке сделать запрос',
          subtitle: 'Перезайдите в аккаунт'
        })
      }
      break
    case HTTP_STATUSES.TEAPOT: {
      if (shouldCallErrorIfFatal) {
        errorCallback?.()
      }

      if (hasAuthData()) {
        emitRequestFailed(response.status, message)
        showSnackbar?.({
          before: errorIcon,
          title: 'Ошибка при попытке сделать запрос',
          subtitle: 'Сообщите нам о проблеме'
        })
      }
      break
    }
    default: {
      // 429 и прочие - тихо, у них свой UX.
      if (response.status >= 500) emitRequestFailed(response.status, message)
      errorCallback?.()
      break
    }
  }

  loadingCallback?.(false)
}
