/**
 * Функция 'formatLessonDate' форматирует переданную дату (в виде строки или объекта Date) в строку,
 * используя длинное представление месяца, числовое представление дня и года.
 * Преобразует входную строку или объект Date в новый объект Date.
 * Затем использует Intl.DateTimeFormatOptions для определения опций форматирования даты,
 * возвращая отформатированную строку, представляющую дату урока.
 */

const FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  year: 'numeric',
  month: 'long',
  day: 'numeric'
})

export const formatLessonDate = (dateString: Date | string): string =>
  FORMATTER.format(new Date(dateString))
