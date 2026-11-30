<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import SecurityCheckIcon from '@/assets/icons/security-check--solid-rounded.svg'
import BaseChip from '@/components/ui/BaseChip.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { findOriginCountry } from '@/mocks/catalog'
import type { PartType } from '@/types/catalog'

/**
 * The part's type ("أصلي" with the security-check icon, or "تجاري") and, next to it, its country
 * of origin. Used wherever a part is listed: search results, offers, cart, orders and the
 * supplier's catalog.
 */
const props = withDefaults(
  defineProps<{ type: PartType; countryId?: string | null; tone?: 'surface' | 'white' }>(),
  { countryId: null, tone: 'surface' },
)
const { t } = useI18n()
const localized = useLocalizedText()

const country = computed(() => findOriginCountry(props.countryId))
const chipClass = computed(() => (props.tone === 'white' ? 'bg-white!' : ''))
</script>

<template>
  <span class="flex flex-wrap items-center gap-2">
    <BaseChip tone="primary" :class="chipClass">
      <template v-if="type === 'original'" #icon>
        <SecurityCheckIcon class="size-4" aria-hidden="true" />
      </template>
      {{ t(`catalog.partTypes.${type}`) }}
    </BaseChip>
    <BaseChip v-if="country" :class="chipClass">
      <span class="sr-only">{{ t('catalog.countryOfOrigin') }}:</span>
      {{ localized(country.name) }}
    </BaseChip>
  </span>
</template>
