<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import ArrowIcon from '@/assets/icons/arrow-right-02--stroke-rounded.svg'
import { useBackNavigation } from '@/composables/useBackNavigation'

/**
 * Round "رجوع" button at the start of a page title, 32px on phones and 48px from `sm`: back to the
 * previous page of the app, or to `fallback` (the page above) when there is none. `glass` sits on
 * the green page hero like its breadcrumb pill; `line` sits on a white page.
 */
withDefaults(defineProps<{ fallback: RouteLocationRaw; tone?: 'glass' | 'line' }>(), {
  tone: 'glass',
})
const { t } = useI18n()
const goBack = useBackNavigation()
</script>

<template>
  <button
    type="button"
    class="grid size-8 shrink-0 place-items-center rounded-full border transition-colors sm:size-12"
    :class="
      tone === 'glass'
        ? 'border-white/30 bg-white/15 text-white backdrop-blur-[8px] hover:bg-white/25'
        : 'border-line bg-white text-primary hover:border-accent'
    "
    :aria-label="t('nav.back')"
    @click="goBack(fallback)"
  >
    <ArrowIcon class="size-4 ltr:-scale-x-100 sm:size-6" aria-hidden="true" />
  </button>
</template>
