import { useI18n } from 'vue-i18n'

/**
 * Dates from the API are UTC instants (`2026-11-17T09:30:00.000Z`). The platform works in Saudi
 * time, so they are shown in Riyadh's time zone whatever the device's, with Gregorian dates and
 * Latin digits like the prices.
 */
export const PLATFORM_TIME_ZONE = 'Asia/Riyadh'

export function formatDateTime(value: string | null | undefined, locale: string): string {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat(`${locale}-u-ca-gregory-nu-latn`, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: PLATFORM_TIME_ZONE,
  }).format(date)
}

/** The design's date: «15/10/2027» (day, month, year in Riyadh), in every language. */
export function formatDate(value: string | null | undefined): string {
  const parts = riyadhParts(value)
  return parts ? `${parts.day}/${parts.month}/${parts.year}` : ''
}

/**
 * The design's deadline: the time alone («10:00 PM») when it falls today in Riyadh, the date
 * before it otherwise («16/10/2027 10:00 PM»).
 */
export function formatDeadline(value: string | null | undefined, now: Date = new Date()): string {
  const parts = riyadhParts(value)
  if (!parts) {
    return ''
  }
  const today = riyadhParts(now.toISOString())
  const sameDay =
    today && today.day === parts.day && today.month === parts.month && today.year === parts.year
  const time = `${parts.hour}:${parts.minute} ${parts.dayPeriod}`
  return sameDay ? time : `${parts.day}/${parts.month}/${parts.year} ${time}`
}

/** The day in Riyadh as `Y-m-d`, the API's date format (`2026-12-08`). */
export function riyadhDay(now: Date = new Date()): string {
  const parts = riyadhParts(now.toISOString())
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : ''
}

function riyadhParts(value: string | null | undefined): Record<string, string> | null {
  if (!value) {
    return null
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return null
  }
  const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: PLATFORM_TIME_ZONE,
  }).formatToParts(date)
  return Object.fromEntries(parts.map((part) => [part.type, part.value]))
}

/** {@link formatDateTime} in the UI language, and the design's {@link formatDate} and deadline. */
export function useDateTime() {
  const { locale } = useI18n()
  return {
    formatDateTime: (value: string | null | undefined) => formatDateTime(value, locale.value),
    formatDate,
    formatDeadline: (value: string | null | undefined) => formatDeadline(value),
  }
}
