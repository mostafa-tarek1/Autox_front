import { useI18n } from 'vue-i18n'

import { ApiError } from '@/services/api/client'

/**
 * What to tell the trader when a call fails: the server's own message (already in the UI
 * language), or a connection hint when the server never answered.
 */
export function useApiErrorMessage() {
  const { t } = useI18n()
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      return error.status === 0 ? t('errors.network') : error.message || t('errors.generic')
    }
    return t('errors.generic')
  }
}
