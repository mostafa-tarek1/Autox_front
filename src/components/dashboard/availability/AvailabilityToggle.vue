<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import ToggleOffIcon from '@/assets/icons/toggle-off--solid-rounded.svg'
import ToggleOnIcon from '@/assets/icons/toggle-on--solid-rounded.svg'

/**
 * A part's answer to an availability request: «متوفر» / «غير متوفر», the same switch as the
 * products table's (Figma "المنتجات"), so the reply reads like the rest of the dashboard.
 */
defineProps<{ part: string; disabled?: boolean }>()
const available = defineModel<boolean>({ required: true })
const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="available"
    :aria-label="t('dashboard.products.availabilityFor', { part })"
    :disabled="disabled"
    class="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-surface p-2 text-body-sm whitespace-nowrap transition-colors hover:bg-accent/30 disabled:pointer-events-none disabled:opacity-60"
    :class="available ? 'text-success' : 'text-secondary'"
    @click="available = !available"
  >
    <ToggleOnIcon v-if="available" class="size-5 shrink-0" aria-hidden="true" />
    <ToggleOffIcon v-else class="size-5 shrink-0 text-placeholder" aria-hidden="true" />
    <span>{{
      available ? t('dashboard.products.available') : t('dashboard.products.unavailable')
    }}</span>
  </button>
</template>
