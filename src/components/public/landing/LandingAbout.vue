<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import storeCounterSm from '@/assets/images/public/store-counter-sm.webp'
import storeCounter from '@/assets/images/public/store-counter.webp'
import RichNodes from '@/components/ui/RichNodes.vue'
import { useLandingSection } from '@/composables/useLandingSection'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { landingStats } from '@/mocks/public'
import { parseRichHtml } from '@/services/api/richHtml'

import SectionBadge from '../SectionBadge.vue'

/**
 * «من نحن» (`GET structures/about`): the admin's heading, text, photo and figures once read, the
 * design's until then. The badge is the page's own; the bundled photo stands in while none is
 * uploaded.
 */
const { t } = useI18n()
const localized = useLocalizedText()
const about = useLandingSection('about')

const title = computed(() =>
  about.value ? (about.value.about_us?.title ?? '') : t('public.landing.about.title'),
)
/** The admin's HTML; `null` shows the design's text. */
const description = computed(() =>
  about.value ? parseRichHtml(about.value.about_us?.description) : null,
)
const photo = computed(() => about.value?.about_us?.image || null)
const stats = computed(() =>
  about.value
    ? (about.value.stats ?? []).slice(0, 4)
    : landingStats.map((stat) => ({
        value: localized(stat.value),
        label: t(`public.landing.stats.${stat.key}`),
      })),
)
</script>

<template>
  <section id="about" class="scroll-mt-[72px] py-16 sm:py-[88px]" aria-labelledby="about-title">
    <div class="page-container flex flex-col items-center gap-[52px]">
      <header class="flex max-w-[792px] flex-col items-center gap-6 text-center">
        <div class="flex flex-col items-center gap-4">
          <SectionBadge>{{ t('public.landing.about.badge') }}</SectionBadge>
          <h2 id="about-title" class="text-h1 text-ink">{{ title }}</h2>
        </div>
        <div class="text-h4 text-secondary">
          <RichNodes v-if="description" :nodes="description" />
          <p v-else>{{ t('public.landing.about.description') }}</p>
        </div>
      </header>

      <div class="relative isolate w-full overflow-hidden rounded-3xl bg-white shadow-card">
        <img
          v-if="photo"
          :src="photo"
          alt=""
          width="1200"
          height="534"
          loading="lazy"
          decoding="async"
          class="h-[420px] w-full object-cover sm:h-[534px]"
        />
        <img
          v-else
          :src="storeCounter"
          :srcset="`${storeCounterSm} 768w, ${storeCounter} 1536w`"
          sizes="(min-width: 1232px) 1200px, 100vw"
          alt=""
          width="1200"
          height="534"
          loading="lazy"
          decoding="async"
          class="h-[420px] w-full object-cover object-[50%_42%] sm:h-[534px]"
        />
        <div class="photo-fade-about absolute inset-0" aria-hidden="true" />
        <dl
          v-if="stats.length"
          class="absolute inset-x-4 bottom-6 grid grid-cols-2 gap-y-4 rounded-3xl border border-white/30 bg-linear-to-r from-white/30 to-neutral-400/30 p-5 backdrop-blur-[8px] sm:inset-x-auto sm:bottom-12 sm:left-1/2 sm:w-[837px] sm:max-w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:grid-cols-4 sm:gap-y-0"
        >
          <div
            v-for="(stat, index) in stats"
            :key="index"
            class="flex flex-col items-center gap-1 text-center"
            :class="index > 0 && 'sm:border-s-[0.6px] sm:border-line/40'"
          >
            <dt class="order-2 text-body-md text-white">{{ stat.label }}</dt>
            <dd class="order-1 text-h1 text-accent tabular-nums" dir="ltr">{{ stat.value }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>
