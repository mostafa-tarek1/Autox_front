<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ArrowLeftIcon from '@/assets/icons/arrow-left-01--stroke-standard.svg'
import ArrowRightIcon from '@/assets/icons/arrow-right-01--stroke-standard.svg'
import { useLandingSection } from '@/composables/useLandingSection'

import SectionBadge from '../SectionBadge.vue'
import TestimonialCard from './TestimonialCard.vue'

/**
 * «التقييمات» (`GET structures/testimonials`): the admin's badge, title and reviews. The reviews
 * appear once read; the badge and title are the design's until then. They turn on their own every
 * 6 seconds, held while the pointer is on them or the keyboard is in them.
 */
const { t } = useI18n()
const AUTOPLAY_MS = 6000
const isDesktop = useMediaQuery('(min-width: 1024px)')
const section = useLandingSection('testimonials')

const badge = computed(() =>
  section.value ? section.value.subtitle : t('public.landing.testimonials.badge'),
)
const title = computed(() =>
  section.value ? section.value.title : t('public.landing.testimonials.title'),
)

const perPage = computed(() => (isDesktop.value ? 3 : 1))
const page = ref(1)
const items = computed(() =>
  (section.value?.items ?? []).filter((item) => item.quote?.trim() && item.name?.trim()),
)
const totalPages = computed(() => Math.max(1, Math.ceil(items.value.length / perPage.value)))
const visible = computed(() =>
  items.value.slice((page.value - 1) * perPage.value, page.value * perPage.value),
)

watch(totalPages, (total) => (page.value = Math.min(page.value, total)))

/** Wraps around at both ends, like the design's always-enabled arrows. */
function go(delta: number): void {
  const total = totalPages.value
  page.value = ((page.value - 1 + delta + total) % total) + 1
}

const hovered = ref(false)
const keyboardFocus = ref(false)
const held = computed(() => hovered.value || keyboardFocus.value)
let timer: ReturnType<typeof setInterval> | undefined

/** From now, the next turn waits the whole interval (after an arrow, too). Browser only. */
function restartAutoplay(): void {
  clearInterval(timer)
  timer = setInterval(() => {
    if (!held.value && totalPages.value > 1) {
      go(1)
    }
  }, AUTOPLAY_MS)
}

function step(delta: number): void {
  go(delta)
  restartAutoplay()
}

/** A mouse click focuses the arrow too: only a keyboard focus holds the reviews. */
function onFocusIn(event: FocusEvent): void {
  try {
    keyboardFocus.value = (event.target as HTMLElement).matches(':focus-visible')
  } catch {
    keyboardFocus.value = false
  }
}

onMounted(restartAutoplay)
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section
    id="testimonials"
    class="scroll-mt-[72px] py-16 sm:py-[88px]"
    aria-labelledby="testimonials-title"
  >
    <div class="page-container flex flex-col items-center gap-[52px]">
      <header class="flex flex-col items-center gap-4 text-center">
        <SectionBadge v-if="badge">{{ badge }}</SectionBadge>
        <h2 id="testimonials-title" class="text-h1 text-ink">{{ title }}</h2>
      </header>

      <div
        v-if="items.length"
        class="flex w-full flex-col items-center gap-8"
        @mouseenter="hovered = true"
        @mouseleave="hovered = false"
        @focusin="onFocusIn"
        @focusout="keyboardFocus = false"
      >
        <!-- Announced only when the visitor turns them, not every 6 seconds. -->
        <ul
          class="grid w-full grid-cols-1 gap-6 lg:grid-cols-3"
          :aria-live="held ? 'polite' : 'off'"
        >
          <li v-for="(item, index) in visible" :key="`${page}-${index}`">
            <TestimonialCard :testimonial="item" />
          </li>
        </ul>

        <div class="flex items-center gap-8">
          <button
            type="button"
            class="grid size-[46px] place-items-center rounded-xl bg-accent p-2 text-primary transition hover:brightness-95"
            :aria-label="t('common.previous')"
            @click="step(-1)"
          >
            <ArrowRightIcon class="size-5 ltr:-scale-x-100" aria-hidden="true" />
          </button>
          <span class="min-w-6 text-center text-body-sm text-secondary tabular-nums" dir="ltr">
            {{ page }}/{{ totalPages }}
          </span>
          <button
            type="button"
            class="grid size-[46px] place-items-center rounded-xl bg-accent p-2 text-primary transition hover:brightness-95"
            :aria-label="t('common.next')"
            @click="step(1)"
          >
            <ArrowLeftIcon class="size-5 ltr:-scale-x-100" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
