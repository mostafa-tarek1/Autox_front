<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import SecurityCheckSolidIcon from '@/assets/icons/security-check--solid-rounded.svg'
import SecurityCheckStrokeIcon from '@/assets/icons/security-check--stroke-rounded.svg'
import BaseChip from '@/components/ui/BaseChip.vue'
import { useLocalizedText, type LocalizedText } from '@/composables/useLocalizedText'
import { findOriginCountry } from '@/mocks/catalog'
import type { PartType } from '@/types/catalog'

/**
 * The part's type ("أصلي" with the security-check icon, or "تجاري") and, next to it, its country
 * of origin. The design draws the icon solid on the search results and the offers page (`solid`)
 * and outlined everywhere else: cart, orders, quotes and the supplier's screens.
 */
const props = withDefaults(
  defineProps<{
    type: PartType
    countryId?: string | null
    /** The country's name as the API sends it; takes precedence over `countryId`. */
    countryName?: LocalizedText | null
    tone?: 'surface' | 'white'
    icon?: 'stroke' | 'solid'
    /** Tone of the type chip; a search result shows a non-original part in the neutral tone. */
    typeTone?: 'primary' | 'neutral'
    chipClass?: string
  }>(),
  {
    countryId: null,
    countryName: null,
    tone: 'surface',
    icon: 'stroke',
    typeTone: 'primary',
    chipClass: '',
  },
)
const { t } = useI18n()
const localized = useLocalizedText()

const country = computed(() => {
  if (props.countryName) {
    return { name: props.countryName }
  }
  return findOriginCountry(props.countryId)
})
const typeIcon = computed(() =>
  props.icon === 'solid' ? SecurityCheckSolidIcon : SecurityCheckStrokeIcon,
)
const chipClasses = computed(() => [props.tone === 'white' ? 'bg-white!' : '', props.chipClass])
</script>

<template>
  <span class="flex flex-wrap items-center gap-2">
    <BaseChip :tone="typeTone" :class="chipClasses">
      <template v-if="type === 'original'" #icon>
        <component :is="typeIcon" class="size-4" aria-hidden="true" />
      </template>
      {{ t(`catalog.partTypes.${type}`) }}
    </BaseChip>
    <BaseChip v-if="country" :class="chipClasses">
      <span class="sr-only">{{ t('catalog.countryOfOrigin') }}:</span>
      {{ localized(country.name) }}
    </BaseChip>
  </span>
</template>
