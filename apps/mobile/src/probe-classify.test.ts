import { describe, expect, test } from 'bun:test'

import {
  classifyMainPage,
  looksLikeMaintenance,
  probeStatus
} from './probe-classify.ts'

const MAINTENANCE_CIT73 = `
<h1>Система временно недоступна <small>Ошибка 503</small></h1>
<p class="lead">Проводится техническое обслуживание.<br>
В ближайшее время доступ к системе возобновится.</p>`

const MAINTENANCE_EDU22 = `
<h1>Система временно недоступна. Идут технические работы. </h1>
<p>СГО <a href="https://netschool.edu22.info/">netschool.edu22.info</a></p>`

describe('looksLikeMaintenance', () => {
  test('ловит страницы техработ из реальных примеров', () => {
    expect(looksLikeMaintenance(MAINTENANCE_CIT73)).toBe(true)
    expect(looksLikeMaintenance(MAINTENANCE_EDU22)).toBe(true)
  })

  test('не путает рабочий дневник', () => {
    expect(
      looksLikeMaintenance('<title>Сетевой город. Образование</title>')
    ).toBe(false)
    expect(looksLikeMaintenance('')).toBe(false)
    expect(looksLikeMaintenance(null)).toBe(false)
  })
})

describe('classifyMainPage', () => {
  test('503 + страница техработ → maintenance, не ok', () => {
    const r = classifyMainPage(503, MAINTENANCE_EDU22)
    expect(r.main).toBe('maintenance')
    expect(r.maintenance).toBe(true)
    expect(r.isDiary).toBe(false)
  })

  test('HTTP 200 со страницей техработ → maintenance, даже если есть «Сетевой город»', () => {
    const r = classifyMainPage(
      200,
      '<title>Сетевой город</title>Система временно недоступна. Идут технические работы.'
    )
    expect(r.main).toBe('maintenance')
    expect(r.isDiary).toBe(false)
  })

  test('HTTP 200 рабочий дневник → ok', () => {
    const r = classifyMainPage(200, '<title>Сетевой город. Образование</title>')
    expect(r.main).toBe('ok')
    expect(r.maintenance).toBe(false)
    expect(r.isDiary).toBe(true)
  })

  test('HTTP 200 но не дневник → unexpected', () => {
    const r = classifyMainPage(200, '<title>Какой-то сайт</title>')
    expect(r.main).toBe('unexpected')
  })

  test('5xx без текста техработ → maintenance', () => {
    expect(classifyMainPage(500, '<h1>oops</h1>').main).toBe('maintenance')
  })

  test('сеть недоступна → unreachable', () => {
    expect(classifyMainPage(0, '').main).toBe('unreachable')
  })

  test('403/429/477 → blocked', () => {
    expect(probeStatus(403, false)).toBe('blocked')
    expect(probeStatus(429, false)).toBe('blocked')
    expect(probeStatus(477, false)).toBe('blocked')
  })
})
