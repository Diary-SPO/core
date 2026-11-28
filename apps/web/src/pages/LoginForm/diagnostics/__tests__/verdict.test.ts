import { describe, expect, test } from 'bun:test'

import type { DiaryProbeResult } from '../../../../shared/api/runtime/types.ts'
import type { LoginDiagnosticsReason } from '../../../../store/loginDiagnostics'
import type { DiagnosticStepResult, RegionProbe } from '../runDiagnostics.ts'
import { explainFailure, type VerdictInput } from '../verdict.ts'

const step = (
  id: DiagnosticStepResult['id'],
  status: DiagnosticStepResult['status'],
  detail = ''
): DiagnosticStepResult => ({ id, label: id, status, detail })

const probe = (patch: Partial<DiaryProbeResult> = {}): DiaryProbeResult => ({
  main: 'ok',
  auth: 'ok',
  status: 401,
  detail: '401 «Введён неверный логин или пароль.»',
  mainStatus: 200,
  mainDetail: '200 «Сетевой город»',
  ...patch
})

const input = (patch: Partial<VerdictInput> = {}): VerdictInput => ({
  reason: 'network' as LoginDiagnosticsReason,
  detail: null,
  steps: [
    step('internet', 'ok'),
    step('vpn', 'ok'),
    step('diary', 'ok'),
    step('diaryAuth', 'ok'),
    step('storage', 'ok'),
    step('region', 'ok')
  ],
  region: null,
  diaryProbe: probe(),
  vpn: { active: false, supported: true },
  ...patch
})

describe('explainFailure', () => {
  test('VPN объявляем только когда детектор его нашёл', () => {
    const verdict = explainFailure(
      input({ vpn: { active: true, supported: true } })
    )
    expect(verdict.kind).toBe('vpn')
    expect(verdict.title).toContain('VPN')

    const unsupported = explainFailure(
      input({ vpn: { active: false, supported: false } })
    )
    expect(unsupported.kind).not.toBe('vpn')
    expect(unsupported.title).not.toContain('VPN')
  })

  test('техработы и блокировка дневника — не вина приложения', () => {
    const down = explainFailure(
      input({ diaryProbe: probe({ main: 'unreachable' }) })
    )
    expect(down.kind).toBe('diary-down')
    expect(down.text).toContain('Мы тут ни при чём')

    const blocked = explainFailure(
      input({ diaryProbe: probe({ auth: 'blocked', status: 477 }) })
    )
    expect(blocked.kind).toBe('diary-blocked')
    expect(blocked.text).toContain('Мы тут ни при чём')
  })

  test('найденный регион важнее пустого ответа', () => {
    const region: RegionProbe = {
      checked: true,
      foundUrl: 'https://netspo.edu22.info',
      foundName: 'Алтайский край',
      results: []
    }
    const verdict = explainFailure(
      input({
        region,
        detail: 'Пустой ответ запроса внутри приложения'
      })
    )
    expect(verdict.kind).toBe('wrong-region')
    expect(verdict.title).toContain('Алтайский край')
  })

  test('пустой ответ при зелёных проверках — нейтральная формулировка', () => {
    const verdict = explainFailure(
      input({ detail: 'Пустой ответ запроса внутри приложения' })
    )
    expect(verdict.kind).toBe('empty-response')
    expect(verdict.title).toBe('Дневник не вернул данные')
    expect(verdict.text).not.toContain('Ошибка')
  })

  test('за неразобранный ответ отвечаем сами', () => {
    const verdict = explainFailure(input({ reason: 'shape' }))
    expect(verdict.kind).toBe('shape')
    expect(verdict.blame).toBe('app')
    expect(verdict.text).toContain('наша сторона')
  })

  test('нет интернета — отдельный диагноз', () => {
    const verdict = explainFailure(
      input({ steps: [step('internet', 'fail'), step('vpn', 'ok')] })
    )
    expect(verdict.kind).toBe('offline')
  })

  test('если всё зелёное — честно говорим, что причина не ясна', () => {
    const verdict = explainFailure(input())
    expect(verdict.kind).toBe('unknown')
    expect(verdict.title).toBe('Причина не ясна')
  })
})
