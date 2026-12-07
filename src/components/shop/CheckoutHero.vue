<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

import BackButton from '@/components/layout/BackButton.vue'
import XPattern from '@/components/ui/XPattern.vue'

/**
 * Green 152px hero of the cart and payment screens: title only (Figma 212:5649). A "رجوع" button
 * leads the title: back to the previous page, or to `back` when there is none.
 */
withDefaults(defineProps<{ title: string; back?: RouteLocationRaw }>(), {
  back: () => ({ name: 'home' }),
})
</script>

<template>
  <section class="relative isolate overflow-hidden bg-primary">
    <XPattern class="hero-x-end absolute top-0 -z-10 h-[237px] w-[333px] text-accent opacity-10" />
    <div class="page-container flex min-h-[152px] items-center py-8 lg:py-10">
      <div class="flex min-w-0 items-center gap-3">
        <BackButton :fallback="back" />
        <h1 class="text-[28px]/[44px] font-bold text-white sm:text-display">{{ title }}</h1>
      </div>
    </div>
  </section>
</template>
