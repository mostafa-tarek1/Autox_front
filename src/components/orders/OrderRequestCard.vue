<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import PolicyIcon from '@/assets/icons/shopping-cart-check-out-02--stroke-rounded.svg'

import OrderActionButton from './OrderActionButton.vue'
import OrderMeta from './OrderMeta.vue'
import SellerOrderBlock from './SellerOrderBlock.vue'
import type { OrderRequest } from './types'

/**
 * Order card of the orders list (Figma 653:15290): number, date, one block per supplier
 * («المورد N»), and the way to the order's page (shipments, returns).
 */
defineProps<{ order: OrderRequest; invoiceLoading?: boolean }>()
const emit = defineEmits<{ invoice: []; showPolicy: [] }>()
const { t } = useI18n()
</script>

<template>
  <article
    class="flex flex-col gap-6 rounded-3xl border border-line bg-white p-4 shadow-card"
    :aria-label="`${t('orders.meta.orderNumber')} ${order.number}`"
  >
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <OrderMeta :icon="BorderIcon" :label="t('orders.meta.orderNumber')">
          <span dir="ltr">{{ order.number }}</span>
        </OrderMeta>
        <OrderMeta :icon="CalendarIcon" :label="t('orders.meta.orderDate')">{{
          order.date
        }}</OrderMeta>
      </div>
      <OrderActionButton :to="{ name: 'order-details', params: { id: order.id } }">
        {{ t('orders.actions.details') }}
      </OrderActionButton>
    </div>

    <SellerOrderBlock
      v-for="entry in order.sellers"
      :key="entry.id"
      :entry="entry"
      :order-id="order.id"
      :invoice-loading="invoiceLoading"
      @invoice="emit('invoice')"
    />

    <button
      type="button"
      class="flex items-center gap-2 self-start text-button text-primary"
      @click="emit('showPolicy')"
    >
      <PolicyIcon class="size-5" aria-hidden="true" />
      <span class="underline underline-offset-2">{{ t('orders.returnPolicy.open') }}</span>
    </button>
  </article>
</template>
