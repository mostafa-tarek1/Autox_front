<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import TimeIcon from '@/assets/icons/time-04--stroke-standard.svg'
import { orderLink } from '@/components/orders/orderLink'
import BaseButton from '@/components/ui/BaseButton.vue'
import StatusChip from '@/components/ui/StatusChip.vue'

import type { QuoteItem, QuoteRequest, QuoteStatus } from './types'

/**
 * One quotation request: its status, dates and parts. Offers open in a side panel; an accepted
 * request links to the order it created (paid by bank transfer).
 */
const props = defineProps<{ request: QuoteRequest; cancelling?: boolean }>()
const emit = defineEmits<{ viewOffers: [request: QuoteRequest]; cancel: [request: QuoteRequest] }>()
const { t } = useI18n()

const TONES: Record<QuoteStatus, 'pending' | 'highlight' | 'success' | 'error'> = {
  open: 'pending',
  quoting_closed: 'highlight',
  accepted: 'success',
  cancelled: 'error',
  expired: 'error',
}

/** «أصلي · اليابان», as the design writes it after the part number. */
function partDetails(item: QuoteItem): string {
  return [item.type ? t(`catalog.partTypes.${item.type}`) : '', item.origin ?? '']
    .filter(Boolean)
    .join(' · ')
}

const isLive = computed(
  () => props.request.status === 'open' || props.request.status === 'quoting_closed',
)

/**
 * The design's single chip while the request is live: «تم تقديم N عروض», or «بانتظار تقديم عروض»
 * while it is open. Any other state (accepted, cancelled, expired, closed without offers) has no
 * design chip: the API's label says it.
 */
const chip = computed<{ tone: 'pending' | 'highlight' | 'success' | 'error'; text: string }>(() => {
  const { status, offers, statusLabel } = props.request
  if (isLive.value && offers.length) {
    return { tone: 'highlight', text: t('quotes.offersSubmitted', { count: offers.length }) }
  }
  if (status === 'open') {
    return { tone: 'pending', text: t('quotes.awaitingOffers') }
  }
  return { tone: TONES[status], text: statusLabel }
})
</script>

<template>
  <article class="flex flex-col gap-4 bg-white p-4">
    <header
      class="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-surface px-4 py-3"
    >
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <StatusChip :tone="chip.tone">{{ chip.text }}</StatusChip>
        <p class="text-body-sm">
          <span class="text-secondary">{{ t('quotes.reference') }}</span>
          <bdi dir="ltr" class="text-ink tabular-nums">{{ request.id }}</bdi>
        </p>
        <p class="flex items-center gap-1 text-body-sm">
          <CalendarIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('quotes.requestDate') }}</span>
          <span class="text-ink tabular-nums">{{ request.date }}</span>
        </p>
        <p v-if="request.status === 'open'" class="flex items-center gap-1 text-body-sm">
          <TimeIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('quotes.respondBy') }}</span>
          <span class="text-ink tabular-nums">{{ request.respondBy }}</span>
        </p>
        <p v-if="isLive" class="flex items-center gap-1 text-body-sm">
          <TimeIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('quotes.validUntil') }}</span>
          <span class="text-ink tabular-nums">{{ request.validUntil }}</span>
        </p>
      </div>
      <button
        v-if="request.canCancel"
        type="button"
        class="grid size-[34px] shrink-0 place-items-center rounded-xl border border-line bg-surface text-secondary transition-colors hover:border-error hover:text-error disabled:opacity-50"
        :aria-label="t('quotes.cancelRequest')"
        :disabled="cancelling"
        @click="emit('cancel', request)"
      >
        <DeleteIcon class="size-4" aria-hidden="true" />
      </button>
    </header>

    <ul class="flex flex-col gap-4">
      <li
        v-for="item in request.items"
        :key="item.id"
        class="flex items-center justify-between gap-2 rounded-lg border border-line p-3"
      >
        <div class="flex min-w-0 flex-col gap-2">
          <p class="text-body-sm text-ink">{{ item.name }}</p>
          <p class="text-body-sm text-muted">
            <bdi dir="ltr">{{ item.partNumber }}</bdi>
            <template v-if="partDetails(item)"> · {{ partDetails(item) }}</template>
          </p>
        </div>
        <span class="shrink-0 text-body-sm text-muted">{{
          t('quotes.quantity', { count: item.quantity })
        }}</span>
      </li>
    </ul>

    <div
      v-if="request.offers.length || request.orderReference"
      class="flex flex-wrap items-center gap-4"
    >
      <BaseButton
        v-if="request.offers.length"
        class="w-fit px-10"
        :variant="request.orderReference ? 'outline' : 'accent'"
        @click="emit('viewOffers', request)"
      >
        {{ t('quotes.viewOffers') }}
      </BaseButton>
      <BaseButton
        v-if="request.orderReference"
        class="w-fit px-10"
        :to="orderLink(request.orderReference)"
      >
        {{ t('quotes.viewOrder') }}
      </BaseButton>
    </div>
  </article>
</template>
