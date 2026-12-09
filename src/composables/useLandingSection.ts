import { onMounted, shallowRef, watch, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { fetchLandingSection, type LandingSections } from '@/services/api/landing'

/**
 * A landing section as the admin saved it, read once mounted and again in another language;
 * `null` until then, or when there is none (`404`) or it failed: the page then shows the design's
 * copy, as the pre-rendered page does.
 */
export function useLandingSection<K extends keyof LandingSections>(
  key: K,
): ShallowRef<LandingSections[K] | null> {
  const { locale } = useI18n()
  // The generic `K` defeats shallowRef's overloads: the type is stated once here.
  const section = shallowRef(null) as ShallowRef<LandingSections[K] | null>
  let generation = 0

  async function load(): Promise<void> {
    const current = ++generation
    try {
      const answer = await fetchLandingSection(key)
      if (current === generation) {
        section.value = answer
      }
    } catch {
      if (current === generation) {
        section.value = null
      }
    }
  }

  onMounted(load)
  watch(locale, load)

  return section
}
