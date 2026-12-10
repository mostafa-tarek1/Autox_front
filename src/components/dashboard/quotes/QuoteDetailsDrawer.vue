<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CouponIcon from '@/assets/icons/coupon-01--stroke-rounded.svg'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { toSupplierQuote, withdrawSupplierOffer } from '@/services/api/supplier/rfqs'

import QuoteItemCard from './QuoteItemCard.vue'
import QuoteStatusChip from './QuoteStatusChip.vue'
import type { SupplierQuote } from './types'

/**
 * "تفاصيل العرض" side panel (Figma 780:10870 / 910:16321): the requested parts and the offered
 * price (before VAT). Nothing about the trader is ever shown to the supplier (spec 014, FR-001).
 * Before the supplier prices a request it is "طلب عرض سعر" with the parts and "اضافة عرض سعر"
 * (Figma 1167:15633). A standing offer the supplier can still price again gets the same button, as
 * "تعديل العرض", to the pricing page. After the reply deadline it can no longer be priced, only
 * withdrawn until the trader accepts an offer (`can_withdraw`): "سحب العرض", after a confirmation.
 * Once the request is read on its own, each part shows its price of one piece and the offer its net
 * after the platform's commission.
 */
const props = defineProps<{ quote: SupplierQuote | null; loading?: boolean; error?: string }>()
const emit = defineEmits<{ retry: []; changed: [quote: SupplierQuote] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const isRequest = computed(() => props.quote?.status === 'awaitingOffer')
const action = computed<'add' | 'edit' | 'withdraw' | null>(() => {
  const quote = props.quote
  if (!quote) {
    return null
  }
  if (isRequest.value) {
    return quote.canQuote ? 'add' : null
  }
  if (!quote.hasOffer) {
    return null
  }
  if (quote.canQuote) {
    return 'edit'
  }
  return quote.canWithdraw ? 'withdraw' : null
})

const isConfirmOpen = ref(false)
const isWithdrawing = ref(false)
const withdrawError = ref('')
watch(
  () => props.quote?.reference,
  () => {
    withdrawError.value = ''
  },
)

async function withdraw(): Promise<void> {
  const quote = props.quote
  if (!quote || isWithdrawing.value) {
    return
  }
  isWithdrawing.value = true
  withdrawError.value = ''
  try {
    emit('changed', toSupplierQuote(await withdrawSupplierOffer(quote.reference)))
    isConfirmOpen.value = false
  } catch (caught) {
    isConfirmOpen.value = false
    withdrawError.value = errorMessage(caught)
  } finally {
    isWithdrawing.value = false
  }
}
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
        v-if="action === 'withdraw'"
        variant="outline"
        class="shrink-0"
        :loading="isWithdrawing"
        @click="isConfirmOpen = true"
      >
        {{ t('dashboard.quotes.details.withdrawOffer') }}
      </BaseButton>
      <BaseButton
        v-else-if="action"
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
        <p v-if="quote.offer" class="flex flex-wrap items-center gap-1 text-body-sm">
          <span class="text-secondary">{{
            t('dashboard.quotes.details.net', { percent: quote.offer.commissionPercent })
          }}</span>
          <PriceTag :amount="quote.offer.net" :grouping="false" decimals tone="primary" />
        </p>
        <p v-if="withdrawError" class="text-caption text-error" role="alert">
          {{ withdrawError }}
        </p>
      </section>
    </div>

    <BaseModal
      v-model:open="isConfirmOpen"
      :title="t('dashboard.quotes.details.withdrawTitle')"
      panel-class="max-w-[385px] px-6 py-10"
    >
      <p class="text-body-md text-secondary">{{ t('dashboard.quotes.details.withdrawHint') }}</p>
      <div class="mt-6 flex flex-col gap-3">
        <BaseButton block :loading="isWithdrawing" @click="withdraw">
          {{ t('dashboard.quotes.details.withdrawOffer') }}
        </BaseButton>
        <BaseButton block variant="outline" @click="isConfirmOpen = false">
          {{ t('dashboard.quotes.details.keepOffer') }}
        </BaseButton>
      </div>
    </BaseModal>
  </DashboardDrawer>
</template>
