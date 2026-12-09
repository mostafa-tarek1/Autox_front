<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { SupplierOrderStatus } from './supplierOrders'

/**
 * The design's pill for its states; a state the design does not draw shows the API's label in a
 * neutral pill, and an unknown one «—».
 */
defineProps<{ status: SupplierOrderStatus | null; label?: string | null }>()
const { t } = useI18n()

/** Pill colours from the "الرئيسية" frame: waiting = orange, payment = blue, active = green, returns/cancel = red. */
const tones: Record<SupplierOrderStatus, string> = {
  awaitingResponse: 'bg-waiting/15 text-waiting',
  awaitingPayment: 'bg-info/10 text-match',
  awaitingTransferConfirmation: 'bg-info/10 text-match',
  paidReadyToShip: 'bg-success/10 text-success',
  inDeliveryPeriod: 'bg-success/10 text-success',
  inReturnPeriod: 'bg-success/10 text-success',
  returnRequested: 'bg-error/15 text-error',
  returned: 'bg-error/15 text-error',
  returnRejected: 'bg-error/15 text-error',
  cancelled: 'bg-error/15 text-error',
}
</script>

<template>
  <span
    v-if="status || label"
    class="inline-flex h-8 items-center justify-center rounded-full p-2 text-sm leading-4 whitespace-nowrap"
    :class="status ? tones[status] : 'bg-surface text-secondary'"
  >
    {{ status ? t(`dashboard.home.status.${status}`) : label }}
  </span>
  <span v-else class="text-body-md text-placeholder" aria-hidden="true">—</span>
</template>
