<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CouponIcon from '@/assets/icons/coupon-01--stroke-rounded.svg'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'

import QuoteItemCard from './QuoteItemCard.vue'
import QuoteStatusChip from './QuoteStatusChip.vue'
import type { SupplierQuote } from './types'

/**
 * "تفاصيل العرض" side panel (Figma 780:10870 / 910:16321): the requested parts and the offered
 * price (before VAT). Nothing about the trader is ever shown to the supplier (spec 014, FR-001).
 * Before the supplier prices a request it is "طلب عرض سعر" with the parts and "اضافة عرض سعر"
 * (Figma 1167:15633). A standing offer the supplier can still change or withdraw gets the same
 * button, as "تعديل العرض", to the pricing page.
 */
const props = defineProps<{ quote: SupplierQuote | null; loading?: boolean; error?: string }>()
const emit = defineEmits<{ retry: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const isRequest = computed(() => props.quote?.status === 'awaitingOffer')
const action = computed<'add' | 'edit' | null>(() => {
  const quote = props.quote
  if (!quote) {
    return null
  }
  if (isRequest.value) {
    return quote.canQuote ? 'add' : null
  }
  return quote.hasOffer && (quote.canQuote || quote.canWithdraw) ? 'edit' : null
})
</script>

<template>
  <DashboardDrawer
    v-model:open="open"
    :title="
      isRequest ? t('dashboard.quotes.details.requestTitle') : t('dashboard.quotes.details.title')
    "
  >
    <template v-if="quote" #header-end>
      <BaseButton
        v-if="action"
        :to="{ name: 'dashboard-quote-offer', params: { id: quote.reference } }"
        class="shrink-0"
      >
        {{
          action === 'add'
            ? t('dashboard.quotes.details.addOffer')
            : t('dashboard.quotes.details.editOffer')
        }}
      </BaseButton>
      <QuoteStatusChip v-else :status="quote.status" />
    </template>

    <div v-if="quote" class="flex flex-col">
      <section
        class="flex flex-col gap-4 px-6 py-4"
        :class="!isRequest && 'border-b border-line'"
        aria-labelledby="quote-requests-title"
      >
        <h3 id="quote-requests-title" class="rounded-lg bg-surface p-3 text-h4 text-ink">
          {{ t('dashboard.quotes.details.customerRequests') }}
        </h3>
        <div
          v-if="error && !quote.items"
          class="flex flex-col items-center gap-4 p-4 text-center"
          role="alert"
        >
          <p class="flex items-center gap-2 text-body-md text-ink">
            <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
            {{ error }}
          </p>
          <BaseButton variant="outline" :loading="loading" @click="emit('retry')">
            {{ t('dashboard.quotes.retry') }}
          </BaseButton>
        </div>
        <p
          v-else-if="!quote.items"
          class="p-4 text-center text-body-md text-secondary"
          role="status"
        >
          {{ t('dashboard.quotes.requestLoading') }}
        </p>
        <ul v-else class="flex flex-col gap-4">
          <li v-for="item in quote.items" :key="item.id">
            <QuoteItemCard :item="item" />
          </li>
        </ul>
      </section>

      <section
        v-if="!isRequest"
        class="flex flex-col gap-4 px-6 py-4"
        aria-labelledby="quote-offered-title"
      >
        <h3 id="quote-offered-title" class="rounded-lg bg-surface p-3 text-h4 text-ink">
          {{ t('dashboard.quotes.details.offered') }}
        </h3>
        <p class="flex items-center gap-2 text-primary">
          <CouponIcon class="size-5 shrink-0" aria-hidden="true" />
          <PriceTag
            v-if="quote.offeredPrice !== null"
            :amount="quote.offeredPrice"
            :grouping="false"
            size="xl"
            tone="primary"
          />
          <span v-else class="text-placeholder" aria-hidden="true">—</span>
        </p>
      </section>
    </div>
  </DashboardDrawer>
</template>
