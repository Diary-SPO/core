import type { Day, Gradebook, Timetable } from '@diary-spo/shared'
import { useLessonModal } from '@store'
import { useRouteNavigator } from '@vkontakte/vk-mini-apps-router'
import { Card, Group, Placeholder } from '@vkontakte/vkui'
import { type FC, memo } from 'react'
import { dayAnchorId, lessonAnchorId, toISODate } from '../../../../shared'
import {
  GRAY,
  MODAL_PAGE_LESSON,
  VKUI_ACCENT_BG
} from '../../../../shared/config'
import { isToday } from '../../lib'
import { formatLessonDate } from '../../lib/formatLessonDate'
import LessonCell from '../LessonCell'
import LessonHeader from '../LessonHeader.tsx'

interface IDailyCard {
  lesson: Day
}

// Порядок совпадает с Date.getDay(): 0 — воскресенье.
const RUS_WEEKDAYS = [
  'воскресенье',
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота'
] as const

const DailyCard: FC<IDailyCard> = ({ lesson }) => {
  const routeNavigator = useRouteNavigator()
  const { setData } = useLessonModal()

  const handleLessonClick = (
    name: string,
    endTime: string,
    startTime: string,
    timetable: Timetable,
    gradebook: Gradebook | undefined
  ) => {
    const lessonId = lessonDate.toISOString()
    const modalData = {
      name,
      endTime,
      startTime,
      timetable,
      gradebook,
      tasks: gradebook?.tasks,
      lessonId
    }

    setData(modalData)
    routeNavigator.showModal(MODAL_PAGE_LESSON)
  }

  const currentDate = new Date()
  const lessonDate = new Date(lesson.date)
  const formattedLessonDate = formatLessonDate(lesson.date)
  const lessonDayOfWeek = RUS_WEEKDAYS[lessonDate.getDay()]

  if (lessonDayOfWeek === 'воскресенье') {
    return
  }

  const isLessonToday = isToday(lessonDate)

  const displayDayStyles = {
    color: isLessonToday ? VKUI_ACCENT_BG : undefined,
    padding: '3px 5px',
    borderRadius: '5px',
    border: `1px solid ${isLessonToday ? VKUI_ACCENT_BG : GRAY}`
  }

  const dayEnded = currentDate > lessonDate
  const displayDay = isLessonToday
    ? 'Сегодня'
    : dayEnded
      ? 'День завершён'
      : undefined

  // @TODO: ??
  const dateISO = toISODate(lessonDate)
  const lessons = lesson.lessons?.map((lesson, lessonIndex) => (
    <LessonCell
      key={lesson.lessonId ?? lesson.startTime}
      lessonDate={lessonDate}
      lesson={lesson}
      anchorId={lessonAnchorId(dateISO, lessonIndex)}
      handleLessonClick={handleLessonClick}
    />
  ))

  return (
    <Card
      className='lessonCard'
      key={lesson.date.toString()}
      id={dayAnchorId(dateISO)}
    >
      <Group
        header={
          <LessonHeader
            lessonDayOfWeek={lessonDayOfWeek}
            formattedLessonDate={formattedLessonDate}
            displayDayStyles={displayDayStyles}
            displayDay={displayDay}
          />
        }
      >
        {lesson.lessons?.length ? lessons : <Placeholder>Пар нет</Placeholder>}
      </Group>
    </Card>
  )
}

export default memo(DailyCard)
