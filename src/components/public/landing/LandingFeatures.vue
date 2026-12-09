<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import ArrowLeftIcon from '@/assets/icons/arrow-left-01--stroke-standard.svg'
import InvoiceIcon from '@/assets/icons/invoice-03--duotone-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--duotone-rounded.svg'
import CartCheckIcon from '@/assets/icons/shopping-cart-check-in-02--duotone-rounded.svg'
import UserGroupIcon from '@/assets/icons/user-group--duotone-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import RichNodes from '@/components/ui/RichNodes.vue'
import { useLandingSection } from '@/composables/useLandingSection'
import { parseRichHtml, type RichNode } from '@/services/api/richHtml'

import SectionBadge from '../SectionBadge.vue'

/**
 * «المميزات» (`GET structures/why_choose_us`): the admin's badge, title and cards once read, the
 * design's until then. The design's four icons go to the cards in order.
 */
const { t } = useI18n()
const section = useLandingSection('why_choose_us')

const ICONS = [SearchIcon, UserGroupIcon, InvoiceIcon, CartCheckIcon] as const
const DESIGN_CARDS = ['smartSearch', 'suppliers', 'quotes', 'orders'] as const

const badge = computed(() =>
  section.value ? section.value.subtitle : t('public.landing.features.badge'),
)
const title = computed(() =>
  section.value ? section.value.title : t('public.landing.features.title'),
)
/** `nodes`: the admin's HTML; `text`: the design's copy. */
const cards = computed<Array<{ title: string; nodes: RichNode[] | null; text: string }>>(() =>
  section.value
    ? (section.value.cards ?? []).map((card) => ({
        title: card.title,
        nodes: parseRichHtml(card.description),
        text: '',
      }))
    : DESIGN_CARDS.map((key) => ({
        title: t(`public.landing.features.items.${key}.title`),
        nodes: null,
        text: t(`public.landing.features.items.${key}.description`),
      })),
)
</script>

<template>
  <section
    id="features"
    class="scroll-mt-[72px] bg-white py-16 sm:py-[88px]"
    aria-labelledby="features-title"
  >
    <div class="page-container flex flex-col items-center gap-12 sm:gap-[72px]">
      <header class="flex flex-col items-center gap-4 text-center">
        <SectionBadge v-if="badge">{{ badge }}</SectionBadge>
        <h2 id="features-title" class="text-h1 text-ink">{{ title }}</h2>
      </header>

      <ul class="grid w-full grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <li
          v-for="(card, index) in cards"
          :key="index"
          class="flex flex-col items-start gap-4 rounded-2xl bg-surface p-6 shadow-card"
        >
          <span class="grid size-[52px] place-items-center rounded-2xl bg-white p-3 text-primary">
            <component :is="ICONS[index % ICONS.length]" class="size-7" aria-hidden="true" />
          </span>
          <div class="flex flex-col gap-2">
            <h3 class="text-h3 text-ink">{{ card.title }}</h3>
            <div class="text-body-sm text-secondary">
              <RichNodes v-if="card.nodes" :nodes="card.nodes" />
              <p v-else>{{ card.text }}</p>
            </div>
          </div>
        </li>
      </ul>

      <BaseButton to="/register">
        {{ t('public.landing.features.cta') }}
        <ArrowLeftIcon class="size-5 ltr:-scale-x-100" aria-hidden="true" />
      </BaseButton>
    </div>
  </section>
</template>
