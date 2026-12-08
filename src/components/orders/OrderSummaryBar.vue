<script setup lang="ts">
import PriceTag from '@/components/ui/PriceTag.vue'
import { useI18n } from 'vue-i18n'

import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-rounded.svg'
import { useLocalizedText } from '@/composables/useLocalizedText'

import OrderMeta from './OrderMeta.vue'
import OrderStatusChip from './OrderStatusChip.vue'
import type { Order } from './types'

/** Grey header strip of an order: status, seller, number, date, total + actions slot. */
withDefaults(defineProps<{ order: Order; hideStatus?: boolean }>(), { hideStatus: false })
const { t } = useI18n()
const localized = useLocalizedText()
</script>

<template>
  <div
    class="flex flex-col gap-4 rounded-lg bg-surface px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
  >
    <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
      <OrderStatusChip v-if="!hideStatus" :status="order.status" :label="order.statusLabel" />
      <OrderMeta v-if="order.seller" :icon="BuildingIcon" :label="t('orders.meta.seller')">{{
        localized(order.seller)
      }}</OrderMeta>
      <OrderMeta :icon="BorderIcon" :label="t('orders.meta.orderNumber')">
        <span dir="ltr">{{ order.number }}</span>
      </OrderMeta>
      <OrderMeta :icon="CalendarIcon" :label="t('orders.meta.orderDate')">{{
        order.date
      }}</OrderMeta>
      <span class="inline-flex items-center gap-1 text-body-sm whitespace-nowrap">
        <PaymentIcon class="size-4 text-primary" aria-hidden="true" />
        <span class="text-secondary">{{
          t(order.kind === 'placed' ? 'orders.meta.totalPaid' : 'orders.meta.total')
        }}</span>
        <PriceTag :grouping="false" :amount="order.total" class="text-h4 text-primary" />
      </span>
    </div>
    <div class="flex flex-wrap items-center gap-4">
      <slot name="actions" />
    </div>
  </div>
</template>
