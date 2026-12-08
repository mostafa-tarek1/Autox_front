<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import HotPriceIcon from '@/assets/icons/hot-price--solid-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseChip from '@/components/ui/BaseChip.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import PriceTag from '@/components/ui/PriceTag.vue'

import type { QuoteOffer, QuoteRequest } from './types'

/**
 * The offers of one request (Figma "العروض" 588:12844), cheapest first, each as «المورد N» with
 * its total (VAT included). Accepting one creates an order paid by bank transfer only.
 */
const props = defineProps<{
  request: QuoteRequest | null
  /** The offer being accepted (`label_position`). */
  accepting?: number | null
  error?: string
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ accept: [offer: QuoteOffer] }>()
const { t } = useI18n()

const offers = computed(() => props.request?.offers ?? [])
const canAccept = computed(() => Boolean(props.request?.canAccept))
const cheapestId = computed(
  () =>
    offers.value.reduce<QuoteOffer | null>(
      (best, offer) => (!best || offer.price < best.price ? offer : best),
      null,
    )?.id,
)
</script>

<template>
  <!-- A full-height white side panel at the inline start. -->
  <BaseModal
    v-model:open="open"
    placement="side"
    panel-class="max-w-[644px] p-6 sm:p-8"
    close-class="top-4 end-4"
    :dismissible="accepting == null"
    labelled-by="quote-offers-title"
  >
    <div class="flex flex-col gap-6">
      <header class="flex flex-col gap-2">
        <h2 id="quote-offers-title" class="text-h3 text-ink">{{ t('quotes.submittedOffers') }}</h2>
        <p class="text-body-sm text-ink">{{ t('quotes.offersCount', { count: offers.length }) }}</p>
      </header>
      <p
        v-if="canAccept"
        class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-sm text-ink"
      >
        <InfoIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
        {{ t('quotes.transferOnly') }}
      </p>
      <p
        v-if="error"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ error }}
      </p>
      <ul class="flex flex-col gap-4">
        <li
          v-for="offer in offers"
          :key="offer.id"
          class="flex flex-wrap items-center justify-between gap-6 rounded-lg border p-3"
          :class="offer.accepted || offer.id === cheapestId ? 'border-accent' : 'border-line'"
        >
          <div class="flex flex-wrap items-center gap-6">
            <span class="text-body-sm text-ink">{{
              t('catalog.supplierLabel', { position: offer.id })
            }}</span>
            <BaseChip v-if="offer.accepted" tone="success" class="h-6 px-2 py-1">
              {{ t('quotes.acceptedOffer') }}
            </BaseChip>
            <BaseChip v-else-if="offer.id === cheapestId" tone="success" class="h-6 px-2 py-1">
              <template #icon><HotPriceIcon class="size-3.5" aria-hidden="true" /></template>
              {{ t('quotes.lowestPrice') }}
            </BaseChip>
          </div>
          <div class="flex items-center gap-6">
            <div class="flex flex-col items-end">
              <PriceTag :amount="offer.price" class="text-h3 text-primary [&_svg]:text-secondary" />
              <span class="text-caption text-secondary">{{ t('quotes.includesVat') }}</span>
            </div>
            <BaseButton
              v-if="canAccept"
              :loading="accepting === offer.id"
              :disabled="accepting != null && accepting !== offer.id"
              @click="emit('accept', offer)"
            >
              {{ t('quotes.accept') }}
            </BaseButton>
          </div>
        </li>
      </ul>
    </div>
  </BaseModal>
</template>
