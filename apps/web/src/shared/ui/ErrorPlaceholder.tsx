import { Button, ButtonGroup, Link, Placeholder } from '@vkontakte/vkui'
import type { FC } from 'react'

export const ErrorPlaceholder: FC<{
  onClick?: () => void
  /** Показать сохранённые данные из кеша и вернуться с полноэкранной ошибки. */
  onShowCache?: () => void
  showCacheLabel?: string
}> = ({ onClick, onShowCache, showCacheLabel }) => (
  <Placeholder
    title='Ошибка при загрузке'
    action={
      <ButtonGroup mode='vertical' align='center'>
        {onClick && (
          <Button size='s' onClick={() => onClick()}>
            Попробовать снова
          </Button>
        )}
        {onShowCache && (
          <Button size='s' mode='secondary' onClick={() => onShowCache()}>
            {showCacheLabel ?? 'Показать данные из кеша'}
          </Button>
        )}
        <Link href='https://vk.me/diary_spo' target='_blank'>
          Сообщить о проблеме
        </Link>
      </ButtonGroup>
    }
  />
)
