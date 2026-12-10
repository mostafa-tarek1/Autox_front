<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-rounded.svg'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'

import OrderActionButton from './OrderActionButton.vue'
import OrderItemRow from './OrderItemRow.vue'
import OrderMeta from './OrderMeta.vue'
import OrderStatusChip from './OrderStatusChip.vue'
import type { SellerOrder } from './types'

/**
 * One seller's part of an order (Figma 588:17789): status, seller, total, actions and lines. The
 * bin («حذف الطلب») asks to cancel the seller's unpaid items (`cancel`, with the seller's name).
 */
const props = defineProps<{
  entry: SellerOrder
  orderId: string
  invoiceLoading?: boolean
  cancelling?: boolean
}>()
const emit = defineEmits<{ invoice: []; cancel: [sellerName: string] }>()
const { t } = useI18n()
const localized = useLocalizedText()

/** «الشركة رقم N», as the design names the API's «المورد N». */
const sellerName = computed(() =>
  props.entry.position
    ? t('catalog.supplierLabel', { position: props.entry.position })
    : localized(props.entry.seller),
)

const isPaid = computed(() => props.entry.status === 'paid')

/** "ادفع الآن" once availability is confirmed; "اعادة الدفع" after a rejected or short transfer. */
const payLabel = computed(() => {
  if (props.entry.status === 'awaitingPayment') {
    return t('orders.actions.payNow')
  }
  return ['paymentRejected', 'paymentIncomplete'].includes(props.entry.status)
    ? t('orders.actions.retryPayment')
    : undefined
})

/** A rejected or short transfer gets another receipt on the same payment; otherwise pay anew. */
const payTarget = computed(() =>
  props.entry.retryPayment
    ? { name: 'checkout-bank-transfer', query: { payment: props.entry.retryPayment } }
    : { name: 'checkout-payment', query: { order: props.orderId } },
)
</script>

<template>
  <section class="flex flex-col gap-6 rounded-2xl border border-line bg-white p-4">
    <div
      class="flex flex-col gap-4 rounded-lg bg-surface px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <OrderStatusChip :status="entry.status" :label="entry.statusLabel" />
        <OrderMeta
          v-if="entry.paymentDeadline"
          :icon="PaymentIcon"
          :label="t('orders.meta.paymentDeadline')"
        >
          <bdi dir="ltr">{{ entry.paymentDeadline }}</bdi>
        </OrderMeta>
        <OrderMeta :icon="BuildingIcon" :label="t('orders.meta.seller')">{{
          sellerName
        }}</OrderMeta>
        <span class="inline-flex items-center gap-1 text-body-sm whitespace-nowrap">
          <PaymentIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('orders.meta.total') }}</span>
          <PriceTag
            :grouping="false"
            :decimals="!Number.isInteger(entry.total)"
            :amount="entry.total"
            class="text-h4 text-primary"
          />
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <template v-if="isPaid">
          <OrderActionButton :aria-busy="invoiceLoading || undefined" @click="emit('invoice')">
            {{ t('orders.actions.invoice') }}
          </OrderActionButton>
          <OrderActionButton :to="{ name: 'order-return', params: { id: orderId } }">
            {{ t('orders.actions.returnOrder') }}
          </OrderActionButton>
        </template>
        <OrderActionButton v-else-if="payLabel" tone="accent" :to="payTarget">
          {{ payLabel }}
        </OrderActionButton>
        <OrderActionButton
          v-if="entry.cancellable?.length"
          icon-only
          :label="t('orders.actions.deleteSeller', { seller: sellerName })"
          :disabled="cancelling"
          :aria-busy="cancelling || undefined"
          @click="emit('cancel', sellerName)"
        >
          <DeleteIcon class="size-4 text-error" aria-hidden="true" />
        </OrderActionButton>
      </div>
    </div>

    <ul class="flex flex-col gap-4">
      <li v-for="item in entry.items" :key="item.id">
        <OrderItemRow :item="item" variant="compact" bordered />
      </li>
    </ul>
  </section>
</template>
