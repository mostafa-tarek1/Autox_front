import { useI18n } from 'vue-i18n'

import { useLocalizedText } from '@/composables/useLocalizedText'
import { findOriginCountry } from '@/mocks/catalog'
import type { PartType } from '@/types/catalog'

/** "أصلي · اليابان": a part's type and country of origin as one line of text. */
export function usePartTypeLabel(): (type: PartType, countryId?: string | null) => string {
  const { t } = useI18n()
  const localized = useLocalizedText()
  return (type, countryId) => {
    const country = findOriginCountry(countryId)
    return [t(`catalog.partTypes.${type}`), country ? localized(country.name) : '']
      .filter(Boolean)
      .join(' · ')
  }
}
