/** Copy the public pages show before the API answers (the landing's figures). */
import type { LocalizedText } from '@/composables/useLocalizedText'

/* ------------------------------------------------------------------ Landing */

/**
 * The design's figures under «من نحن», shown until `GET structures/about` answers. Arabic writes
 * the figure as the design does (+50.000), English as 50,000+; Urdu has the Arabic, as the API
 * gives it (C-246).
 */
export const landingStats: readonly { key: string; value: LocalizedText }[] = [
  { key: 'parts', value: { ar: '+50.000', en: '50,000+', ur: '+50.000' } },
  { key: 'categories', value: '14' },
  { key: 'brands', value: '22' },
  { key: 'carMakes', value: '24' },
]
