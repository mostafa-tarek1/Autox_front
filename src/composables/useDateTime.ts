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

/** {@link formatDateTime} in the UI language. */
export function useDateTime() {
  const { locale } = useI18n()
  return {
    formatDateTime: (value: string | null | undefined) => formatDateTime(value, locale.value),
  }
}
