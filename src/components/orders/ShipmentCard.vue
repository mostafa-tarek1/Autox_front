<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'

import OrderActionButton from './OrderActionButton.vue'
import OrderItemRow from './OrderItemRow.vue'
import OrderMeta from './OrderMeta.vue'
import OrderStatusChip from './OrderStatusChip.vue'
import type { Shipment } from './types'

const props = withDefaults(
  defineProps<{ shipment: Shipment; orderId: string; allowReturn?: boolean }>(),
  { allowReturn: false },
)
const { t } = useI18n()
const canReturn = computed(
  () => props.shipment.canRequestReturn ?? props.shipment.status === 'delivered',
)
</script>

<template>
  <section
    class="flex flex-col gap-8 rounded-2xl border border-line px-3 pt-2 pb-3"
    :aria-label="t('orders.shipment', { number: shipment.number })"
  >
    <header
      class="flex flex-col gap-3 rounded-xl bg-surface p-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex flex-wrap items-center gap-x-8 gap-y-2">
        <h3 class="text-h4 text-ink">
          {{ shipment.label ?? t('orders.shipment', { number: shipment.number }) }}
        </h3>
        <OrderStatusChip :status="shipment.status" :label="shipment.statusLabel" />
        <OrderMeta
          v-if="shipment.trackingNumber"
          :icon="BorderIcon"
          :label="t('orders.meta.trackingNumber')"
        >
          <span dir="ltr">{{ shipment.trackingNumber }}</span>
        </OrderMeta>
      </div>
      <!-- A «لم تصل» report and a return both open once the item counts as received (spec 011). -->
      <div v-if="allowReturn && canReturn" class="flex flex-wrap items-center gap-4">
        <OrderActionButton
          :to="{ name: 'order-return', params: { id: orderId }, query: { type: 'not_received' } }"
        >
          {{ t('orders.actions.reportProblem') }}
        </OrderActionButton>
        <OrderActionButton :to="{ name: 'order-return', params: { id: orderId } }">
          {{ t('orders.actions.return') }}
        </OrderActionButton>
      </div>
    </header>
    <ul class="flex flex-col gap-8">
      <li v-for="item in shipment.items" :key="item.id">
        <OrderItemRow :item="item" />
      </li>
    </ul>
  </section>
</template>
