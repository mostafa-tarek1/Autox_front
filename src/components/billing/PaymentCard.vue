<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--duotone-rounded.svg'
import MoneyIcon from '@/assets/icons/money-04--duotone-rounded.svg'
import PaymentIcon from '@/assets/icons/payment-02--duotone-rounded.svg'
import { orderLink } from '@/components/orders/orderLink'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import StatusChip from '@/components/ui/StatusChip.vue'

import InfoItem from './InfoItem.vue'
import type { PaymentRow } from './types'

/** One payment of «سجل المدفوعات»: status, order, amount, method and day. */
defineProps<{ payment: PaymentRow }>()
const { t } = useI18n()
</script>

<template>
  <article
    class="flex flex-col gap-6 rounded-3xl border border-line bg-white px-4 pt-4 pb-3 shadow-card"
  >
    <header
      class="flex flex-col gap-3 rounded-lg bg-surface px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-6">
        <StatusChip :tone="payment.status.tone">{{
          payment.status.key
            ? t(`billing.paymentStatus.${payment.status.key}`)
            : payment.status.label
        }}</StatusChip>
        <p class="flex items-center gap-1 text-body-sm">
          <BorderIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('billing.orderNumber') }}</span>
          <span dir="ltr" class="text-ink">#{{ payment.orderNumber }}</span>
        </p>
      </div>
      <!-- Phones: the actions share one row in equal columns. -->
      <div
        class="grid auto-cols-fr grid-flow-col gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-6"
      >
        <BaseButton
          variant="outline"
          size="sm"
          class="h-[38px] px-2! sm:px-6!"
          :to="orderLink(payment.orderNumber)"
        >
          {{ t('billing.orderDetails') }}
        </BaseButton>
        <BaseButton
          v-if="payment.complete"
          size="sm"
          class="h-9 self-center px-2! sm:px-6!"
          :to="payment.complete"
        >
          {{ t('billing.completePayment') }}
        </BaseButton>
      </div>
    </header>

    <div class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-x-12 sm:gap-y-4 lg:gap-x-36">
      <InfoItem :label="t('billing.amount')" :icon="MoneyIcon">
        <PriceTag :amount="payment.amount" class="text-primary [&_svg]:text-secondary" />
      </InfoItem>
      <InfoItem :label="t('billing.paymentMethod')" :icon="PaymentIcon">
        {{ t(payment.methodKey) }}
      </InfoItem>
      <InfoItem :label="t('billing.transactionDate')" :icon="CalendarIcon">
        <span class="tabular-nums">{{ payment.date }}</span>
      </InfoItem>
    </div>
  </article>
</template>
