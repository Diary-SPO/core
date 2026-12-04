import type { Day, Nullable } from '@diary-spo/shared'
import { HorizontalScroll } from '@vkontakte/vkui'
import { type FC, memo } from 'react'

import { transformData } from './lib'
import { LessonGrades } from './ui'

import './RecentMarks.styles.css'

interface RecentMarksProps {
  lessonsState: Nullable<Day[]>
  shouldReverse?: boolean
}

export const RecentMarks: FC<RecentMarksProps> = memo(
  ({ lessonsState, shouldReverse }) => {
    const data = transformData(lessonsState)
    if (shouldReverse) data.reverse() // transformData всегда новый массив

    return (
      <HorizontalScroll
        className='recentMarks'
        showArrows
        getScrollToLeft={(i) => i - 120}
        getScrollToRight={(i) => i + 120}
      >
        <div className='recentMarks__wrapper'>
          {data.map(([day, lessonGrades]) => (
            <LessonGrades key={day} day={day} lessonGrades={lessonGrades} />
          ))}
        </div>
      </HorizontalScroll>
    )
  }
)
