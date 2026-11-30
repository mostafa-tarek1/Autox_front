<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import ArrowIcon from '@/assets/icons/arrow-right-02--stroke-standard.svg'
import AppLogo from '@/components/ui/AppLogo.vue'

/**
 * Top bar of the standalone supplier pages (Figma 863:13271 "اضافة عرض سعر", 1319:14277
 * "الفاتورة"): "رجوع" at the start and the logo centred, 94px tall. Without `back` (the PIN screen
 * 1195:16117) only the logo shows, in an 80px bar.
 */
defineProps<{ back?: RouteLocationRaw }>()
const { t } = useI18n()
</script>

<template>
  <header class="sticky top-0 z-30 bg-white/90 shadow-soft backdrop-blur-[16px]">
    <div
      class="page-container grid grid-cols-[1fr_auto_1fr] items-center gap-4"
      :class="back ? 'h-[94px]' : 'h-20'"
    >
      <span v-if="!back" aria-hidden="true" />
      <RouterLink
        v-else
        :to="back"
        class="flex h-[46px] w-fit items-center gap-2 rounded-xl border border-line bg-surface px-4 text-button text-primary transition-colors hover:border-accent sm:px-6"
      >
        <ArrowIcon class="size-5 shrink-0 ltr:-scale-x-100" aria-hidden="true" />
        {{ t('dashboard.back') }}
      </RouterLink>
      <RouterLink :to="{ name: 'dashboard' }" :aria-label="t('dashboard.nav.home')">
        <AppLogo class="h-8 w-[119px]" />
      </RouterLink>
    </div>
  </header>
</template>
