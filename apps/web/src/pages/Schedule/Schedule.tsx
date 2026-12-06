import { useLessonFocus, useLessonModal } from '@store'
import { useRouteNavigator } from '@vkontakte/vk-mini-apps-router'
import { Div, Group, Header, PullToRefresh } from '@vkontakte/vkui'
import { endOfWeek } from 'date-fns/endOfWeek'
import { startOfWeek } from 'date-fns/startOfWeek'
import { type FC, useCallback, useEffect, useRef, useState } from 'react'

import {
  dayAnchorId,
  ErrorPlaceholder,
  isNeedToUpdateCache,
  lessonAnchorId,
  toISODate
} from '../../shared'
import { MODAL_PAGE_LESSON } from '../../shared/config'

import { RecentMarks } from '../../widgets'
import type { Props } from '../types.ts'

import { hasCachedLessons, readCachedLessons, useScheduleData } from './api'
import { Layout } from './layout'
import { getWeekString } from './lib'

import ScheduleAsideButtons, {
  type WeekDirection,
  type WeekNavApi
} from './ui/ScheduleAsideButtons.tsx'
import ScheduleGroup from './ui/ScheduleGroup'
import {
  RecentMarksSkeleton,
  ScheduleGroupSkeleton
} from './ui/ScheduleSkeletons'

const Schedule: FC<Props> = ({ id }) => {
  /** Управление данными **/
  const newDate = new Date()
  const cachedDate = new Date(localStorage.getItem('currentDate') ?? '')
  const currentDate =
    cachedDate && cachedDate.getFullYear() >= 2023 ? cachedDate : newDate

  const [endDate, setEndDate] = useState<Date>(endOfWeek(currentDate))
  const [startDate, setStartDate] = useState<Date>(startOfWeek(currentDate))

  const {
    getActualUserLessons,
    isLoading,
    isError,
    rateSnackbar,
    data: lessonsState,
    showSnackbar,
    setData,
    snackbar,
    setIsError
  } = useScheduleData()

  const getLessons = async (options?: {
    userInitiated?: boolean
    silent?: boolean
  }) => getActualUserLessons(startDate, endDate, options)

  const { focus, clearFocus } = useLessonFocus()
  const { setData: setLessonModal } = useLessonModal()
  const routeNavigator = useRouteNavigator()
  const flashDone = useRef(false)
  const modalOpened = useRef(false)

  useEffect(() => {
    if (!focus) return
    const date = new Date(`${focus.dateISO}T00:00:00`)
    if (Number.isNaN(date.getTime())) {
      clearFocus()
      return
    }
    const start = startOfWeek(date)
    const end = endOfWeek(date)
    setStartDate(start)
    setEndDate(end)
    void getActualUserLessons(start, end)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  useEffect(() => {
    if (!focus) {
      flashDone.current = false
      modalOpened.current = false
      return
    }
    if (isLoading || (!lessonsState && !isError)) return

    const resolveLessonIndex = (): number => {
      if (focus.lessonIndex >= 0) return focus.lessonIndex
      if (!focus.subjectName || !lessonsState) return -1
      const day = lessonsState.find(
        (item) => toISODate(new Date(item.date)) === focus.dateISO
      )
      const index =
        day?.lessons?.findIndex(
          (lesson) => lesson.name === focus.subjectName
        ) ?? -1
      return index
    }

    const lessonIndex = resolveLessonIndex()

    if (
      focus.openLessonModal &&
      !modalOpened.current &&
      lessonsState &&
      lessonIndex >= 0
    ) {
      const day = lessonsState.find(
        (item) => toISODate(new Date(item.date)) === focus.dateISO
      )
      const lesson = day?.lessons?.[lessonIndex]
      if (lesson?.name) {
        modalOpened.current = true
        setLessonModal({
          name: lesson.name,
          endTime: lesson.endTime,
          startTime: lesson.startTime,
          timetable: lesson.timetable,
          gradebook: lesson.gradebook,
          tasks: lesson.gradebook?.tasks,
          lessonId: new Date(day!.date).toISOString()
        })
        void routeNavigator.showModal(MODAL_PAGE_LESSON)
      }
    }

    const flash = (target: HTMLElement) => {
      const hover = 'var(--vkui--color_transparent--hover)'
      try {
        target.animate(
          [{ backgroundColor: 'transparent' }, { backgroundColor: hover }],
          {
            duration: 600,
            iterations: 4,
            direction: 'alternate',
            easing: 'ease-in-out'
          }
        )
      } catch {
        const prevBackground = target.style.background
        target.style.background = hover
        setTimeout(() => {
          target.style.background = prevBackground
        }, 2400)
      }
    }
    const nearestDay = (): HTMLElement | null => {
      let best: HTMLElement | null = null
      let bestDiff = Number.POSITIVE_INFINITY
      const wanted = new Date(`${focus.dateISO}T00:00:00`).getTime()
      for (const el of document.querySelectorAll<HTMLElement>('[id^="day-"]')) {
        const stamp = new Date(`${el.id.slice(4)}T00:00:00`).getTime()
        if (Number.isNaN(stamp)) continue
        const diff = Math.abs(stamp - wanted)
        if (diff < bestDiff) {
          bestDiff = diff
          best = el
        }
      }
      return bestDiff <= 3 * 24 * 3600 * 1000 ? best : null
    }
    const findTarget = (): HTMLElement | null => {
      const index = lessonIndex >= 0 ? lessonIndex : focus.lessonIndex
      const dayEl = document.getElementById(dayAnchorId(focus.dateISO))
      const lessonEl =
        index >= 0
          ? document.getElementById(lessonAnchorId(focus.dateISO, index))
          : null
      return lessonEl ?? dayEl ?? nearestDay()
    }
    const isReady = (el: HTMLElement | null): el is HTMLElement => {
      if (!el || el.offsetParent === null) return false
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }
    const attempt = (): boolean => {
      if (flashDone.current) return true
      const target = findTarget()
      if (!isReady(target)) return false
      flashDone.current = true
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setTimeout(() => {
        const live = findTarget()
        if (!isReady(live)) return
        flash(live)
      }, 650)
      return true
    }
    const timers = [
      window.setTimeout(() => {
        if (attempt()) clearFocus()
      }, 350),
      window.setTimeout(() => {
        attempt()
        clearFocus()
      }, 1200)
    ]
    return () => timers.forEach((timer) => clearTimeout(timer))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, lessonsState, isLoading, isError])

  const getDataOnMount = () => {
    if (focus) return

    const savedLessons = readCachedLessons()

    // Кеш есть - сразу показываем его (даже если есть соединение), плашка + тихое обновление в фоне.
    if (savedLessons && savedLessons.length > 0) {
      setData(savedLessons)

      // Плашка при открытии, что данные взяты из кеша.
      showSnackbar({
        layout: 'vertical',
        action: 'Загрузить новые',
        onActionClick: () => getLessons(),
        title: 'Данные взяты из кеша'
      })

      if (isNeedToUpdateCache('lastLessonsFetchTime')) {
        // Фоновое обновление при открытии: при ошибке подключения остаёмся на кеше,
        // без полноэкранной проверки ошибок и без прятания кеша под загрузкой.
        void getLessons({ silent: true })
      }

      return
    }

    // Кеша нет - обычная загрузка.
    void getLessons()
  }

  useEffect(getDataOnMount, [])

  const weekString = getWeekString(startDate, endDate)

  const isNoMarks =
    Boolean(lessonsState?.length) &&
    !lessonsState?.some((day) =>
      day.lessons?.some((lesson) => (lesson.gradebook?.tasks?.length ?? 0) > 0)
    )

  const weekNavApiRef = useRef<WeekNavApi>({
    changeWeek: () => undefined
  })
  const [slideDir, setSlideDir] = useState<WeekDirection | null>(null)
  const [slideKey, setSlideKey] = useState(0)

  const onWeekNavReady = useCallback((api: WeekNavApi) => {
    weekNavApiRef.current = api
  }, [])

  const bumpSlide = (direction: WeekDirection) => {
    setSlideDir(direction)
    setSlideKey((key) => key + 1)
  }

  const MarksHeader = (
    <Header size='s'>Оценки за неделю{isNoMarks ? ' отсутствуют' : ''}</Header>
  )

  if (isError) {
    return (
      <ErrorPlaceholder
        onClick={() => getLessons({ userInitiated: true })}
        onShowCache={
          hasCachedLessons()
            ? () => {
                setData(readCachedLessons() ?? [])
                setIsError(false)
              }
            : undefined
        }
      />
    )
  }

  const slideClass =
    slideDir === 'next'
      ? 'diary-week-slide diary-week-slide--next'
      : slideDir === 'prev'
        ? 'diary-week-slide diary-week-slide--prev'
        : 'diary-week-slide'

  return (
    <Layout id={id}>
      <PullToRefresh
        onRefresh={() => getLessons({ userInitiated: true })}
        isFetching={isLoading}
      >
        <Div className='diary-schedule-flush'>
          <Group header={MarksHeader}>
            <div key={`marks-${slideKey}`} className={slideClass}>
              {isLoading ? (
                <RecentMarksSkeleton />
              ) : (
                <RecentMarks lessonsState={lessonsState} shouldReverse />
              )}
            </div>
          </Group>
          <Group
            header={
              <ScheduleAsideButtons
                handleGetLesson={getActualUserLessons}
                showSnackbar={showSnackbar}
                endDate={endDate}
                startDate={startDate}
                setEndDate={setEndDate}
                setStartDate={setStartDate}
                weekString={weekString}
                onWeekChange={bumpSlide}
                onReady={onWeekNavReady}
              />
            }
          >
            <div key={`schedule-${slideKey}`} className={slideClass}>
              {isLoading ? (
                <ScheduleGroupSkeleton />
              ) : (
                <ScheduleGroup
                  lessonsState={lessonsState}
                  onSwipeWeek={(direction) =>
                    weekNavApiRef.current.changeWeek(direction)
                  }
                />
              )}
            </div>
          </Group>
        </Div>
        {snackbar}
        {rateSnackbar}
      </PullToRefresh>
    </Layout>
  )
}

export default Schedule
