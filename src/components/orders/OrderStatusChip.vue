<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'

import CancelCircleIcon from '@/assets/icons/cancel-circle--stroke-rounded.svg'
import CheckmarkCircleIcon from '@/assets/icons/checkmark-circle-01--stroke-rounded.svg'
import FileBlockIcon from '@/assets/icons/file-block--stroke-standard.svg'
import HourglassIcon from '@/assets/icons/hourglass--stroke-standard.svg'
import MoneyRemoveIcon from '@/assets/icons/money-remove-01--stroke-standard.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-standard.svg'
import PaymentSuccessIcon from '@/assets/icons/payment-success-02--stroke-standard.svg'
import CartRemoveIcon from '@/assets/icons/shopping-cart-remove-02--stroke-standard.svg'
import TimeIcon from '@/assets/icons/time-04--stroke-standard.svg'
import TrolleyIcon from '@/assets/icons/trolley-02--stroke-standard.svg'
import VanIcon from '@/assets/icons/van--stroke-standard.svg'

import type { OrderStatus, ReturnStatus } from './types'

interface ChipStyle {
  /** Optional: a chip may have no icon. */
  icon?: Component | string
  /** Background, text and icon classes, all from design tokens. */
  surface: string
  text: string
  iconColor: string
}

/** `label`: the API's own wording, shown instead of ours (the style still follows `status`). */
const props = defineProps<
  | { kind?: 'order'; status: OrderStatus; label?: string }
  | { kind: 'return'; status: ReturnStatus; label?: string }
>()

const { t } = useI18n()

const orderStyles: Record<OrderStatus, ChipStyle> = {
  awaitingAvailability: {
    icon: TimeIcon,
    surface: 'bg-orange/10',
    text: 'text-ink',
    iconColor: 'text-orange',
  },
  quantityUnavailable: {
    icon: CartRemoveIcon,
    surface: 'bg-orange/10',
    text: 'text-orange',
    iconColor: 'text-orange',
  },
  paymentRejected: {
    icon: FileBlockIcon,
    surface: 'bg-orange/10',
    text: 'text-error',
    iconColor: 'text-error',
  },
  paymentIncomplete: {
    icon: MoneyRemoveIcon,
    surface: 'bg-orange/10',
    text: 'text-error',
    iconColor: 'text-error',
  },
  awaitingPayment: {
    icon: PaymentIcon,
    surface: 'bg-success/10',
    text: 'text-success',
    iconColor: 'text-success',
  },
  paid: {
    icon: CheckmarkCircleIcon,
    surface: 'bg-success/10',
    text: 'text-success',
    iconColor: 'text-success',
  },
  awaitingPaymentConfirmation: {
    icon: PaymentSuccessIcon,
    surface: 'bg-orange/10',
    text: 'text-ink',
    iconColor: 'text-orange',
  },
  preparing: {
    icon: TrolleyIcon,
    surface: 'bg-info/10',
    text: 'text-ink',
    iconColor: 'text-primary',
  },
  shipping: {
    icon: TrolleyIcon,
    surface: 'bg-info/10',
    text: 'text-ink',
    iconColor: 'text-primary',
  },
  delivered: {
    icon: CheckmarkCircleIcon,
    surface: 'bg-accent/20',
    text: 'text-success',
    iconColor: 'text-success',
  },
  completed: {
    icon: VanIcon,
    surface: 'bg-success/10',
    text: 'text-success',
    iconColor: 'text-success',
  },
}

const returnStyles: Record<ReturnStatus, ChipStyle> = {
  underReview: {
    icon: HourglassIcon,
    surface: 'bg-orange/10',
    text: 'text-ink',
    iconColor: 'text-orange',
  },
  rejected: {
    icon: CancelCircleIcon,
    surface: 'bg-error/10',
    text: 'text-error',
    iconColor: 'text-error',
  },
  refunded: {
    icon: CheckmarkCircleIcon,
    surface: 'bg-accent/20',
    text: 'text-ink',
    iconColor: 'text-primary',
  },
}

const chip = computed(() =>
  props.kind === 'return'
    ? {
        style: returnStyles[props.status],
        label: props.label || t(`returns.status.${props.status}`),
      }
    : {
        style: orderStyles[props.status],
        label: props.label || t(`orders.status.${props.status}`),
      },
)
</script>

<template>
  <!-- One line from sm; on phones a long label (English) may wrap inside the panel. The 16px
    radius equals the pill radius at the 32px single-line height. -->
  <span
    class="inline-flex min-h-8 max-w-full items-center justify-center gap-1 rounded-2xl px-2 py-1 text-center text-body-sm sm:shrink-0 sm:whitespace-nowrap"
    :class="[chip.style.surface, chip.style.text]"
  >
    <component
      :is="chip.style.icon"
      v-if="chip.style.icon"
      class="size-4 shrink-0"
      :class="chip.style.iconColor"
      aria-hidden="true"
    />
    {{ chip.label }}
  </span>
</template>
