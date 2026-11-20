import type { DiaryProbeResult } from '../../../shared/api/runtime/types.ts'
import type { LoginDiagnosticsReason } from '../../../store/loginDiagnostics'
import type { DiagnosticStepResult, RegionProbe } from './runDiagnostics.ts'

export interface VpnState {
  active: boolean
  supported: boolean
}

export interface VerdictInput {
  reason: LoginDiagnosticsReason | null
  detail: string | null
  steps: DiagnosticStepResult[]
  region: RegionProbe | null
  diaryProbe: DiaryProbeResult | null
  vpn: VpnState
}

export type VerdictKind =
  | 'shape'
  | 'vpn'
  | 'offline'
  | 'diary-down'
  | 'diary-blocked'
  | 'diary-changed'
  | 'wrong-region'
  | 'session'
  | 'credentials'
  | 'empty-response'
  | 'unknown'

export interface Verdict {
  kind: VerdictKind
  title: string
  text: string
  blame: 'app' | 'external' | 'credentials' | 'settings' | 'unknown'
}

/** Собирает диагноз из результатов проверок. */
export const explainFailure = (input: VerdictInput): Verdict => {
  const { reason, detail, steps, region, diaryProbe, vpn } = input
  const step = (id: DiagnosticStepResult['id']) =>
    steps.find((item) => item.id === id)

  if (reason === 'shape') {
    return {
      kind: 'shape',
      title: 'Дневник прислал необычный ответ',
      text: 'Мы не смогли разобрать данные, которые прислал дневник. Это уже наша сторона — спасибо, что написали, поправим.',
      blame: 'app'
    }
  }

  // Про VPN говорим только когда нативный детектор реально его нашёл.
  if (vpn.supported && vpn.active) {
    return {
      kind: 'vpn',
      title: 'Похоже, у вас включён VPN',
      text: 'Дневник отклоняет запросы, которые идут через VPN. Выключите VPN и попробуйте войти снова.',
      blame: 'external'
    }
  }

  if (step('internet')?.status === 'fail') {
    return {
      kind: 'offline',
      title: 'Нет подключения к интернету',
      text: 'Проверьте Wi‑Fi или мобильную сеть и попробуйте ещё раз.',
      blame: 'external'
    }
  }

  if (diaryProbe?.main === 'blocked' || diaryProbe?.auth === 'blocked') {
    return {
      kind: 'diary-blocked',
      title: 'Дневник заблокировал запрос',
      text: 'Сработала защита сайта дневника. Мы тут ни при чём — попробуйте позже или с другой сети.',
      blame: 'external'
    }
  }
  const diaryDown =
    diaryProbe?.main === 'unreachable' ||
    diaryProbe?.auth === 'unreachable' ||
    diaryProbe?.main === 'maintenance' ||
    diaryProbe?.auth === 'maintenance'
  if (diaryDown || step('diary')?.status === 'fail') {
    return {
      kind: 'diary-down',
      title: 'У дневника технические работы :(',
      text: 'Сайт дневника сейчас не отвечает. Мы тут ни при чём — подождите немного и попробуйте снова.',
      blame: 'external'
    }
  }
  if (diaryProbe?.main === 'unexpected' || diaryProbe?.auth === 'unexpected') {
    return {
      kind: 'diary-changed',
      title: 'Дневник ответил необычно',
      text: 'Похоже, дневник изменил формат ответа. Мы разбираемся, попробуйте зайти позже.',
      blame: 'external'
    }
  }

  if (region?.foundUrl) {
    return {
      kind: 'wrong-region',
      title: `Нашли ваш регион: «${region.foundName ?? 'другой'}»`,
      text: 'Вход в него прошёл. Переключитесь на этот регион — расписание и оценки появятся.',
      blame: 'settings'
    }
  }

  if (reason === 'session') {
    return {
      kind: 'session',
      title: 'Сессия дневника истекла',
      text: 'Нужно войти заново. Если пароль сохранён, приложение сделает это само — кнопка ниже.',
      blame: 'external'
    }
  }

  if (reason === 'repeated') {
    return {
      kind: 'credentials',
      title: 'Не подошёл логин или пароль',
      text: 'Дневник не принял данные для входа. Проверьте логин, пароль и выбранный регион.',
      blame: 'credentials'
    }
  }

  if (detail && /пустой ответ/i.test(detail)) {
    return {
      kind: 'empty-response',
      title: 'Дневник не вернул данные',
      text: 'Проверки прошли, но один из запросов вернул пустой ответ. Попробуйте ещё раз — если повторится, напишите нам с отчётом.',
      blame: 'unknown'
    }
  }

  return {
    kind: 'unknown',
    title: 'Причина не ясна',
    text: 'Все проверки прошли, но войти не вышло. Напишите нам с отчётом ниже — разберёмся.',
    blame: 'unknown'
  }
}
