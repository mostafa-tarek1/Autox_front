<script setup lang="ts">
import { computed, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-standard.svg'
import CancelIcon from '@/assets/icons/cancel-circle--stroke-rounded.svg'
import HourglassIcon from '@/assets/icons/hourglass--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import CheckoutLayout from '@/components/shop/CheckoutLayout.vue'
import OrderSummary from '@/components/shop/OrderSummary.vue'
import ShopCard from '@/components/shop/ShopCard.vue'
import SummaryRow from '@/components/shop/SummaryRow.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { usePaymentStatus } from '@/composables/usePaymentStatus'
import { METHOD_COPY, summarize, type Payment, type PaymentStatus } from '@/services/api/payments'
import { amount } from '@/services/api/types'

/**
 * One payment's page, `/payments/{reference}` (spec 009 §4): where the provider returns the trader,
 * and where the payment's notifications lead. Its status is read from the server, which asks the
 * provider while it is `pending`, every 2.5 s until it settles or its hold ends; nothing in the
 * return URL is trusted. A signed-out trader signs in and comes back here.
 */
type Tone = 'success' | 'waiting' | 'warning' | 'error'

const TONES: Record<PaymentStatus, Tone> = {
  paid: 'success',
  pending: 'waiting',
  awaiting_receipt: 'waiting',
  under_review: 'waiting',
  short: 'warning',
  failed: 'error',
  expired: 'error',
  cancelled: 'error',
}
const TONE_ICONS: Record<Tone, Component> = {
  success: TickIcon,
  waiting: HourglassIcon,
  warning: AlertIcon,
  error: CancelIcon,
}
const TONE_CLASSES: Record<Tone, string> = {
  success: 'bg-accent text-primary',
  waiting: 'bg-primary/10 text-primary',
  warning: 'bg-orange/10 text-orange',
  error: 'bg-error/10 text-error',
}

interface DetailRow {
  key: string
  label: string
  amount?: number
  text?: string
  ltr?: boolean
}

const { t, locale } = useI18n()
const route = useRoute()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const reference = computed(() => String(route.params.reference ?? ''))
const { payment, error, isLoading, refresh } = usePaymentStatus(reference)

/** Status labels and method names come back in the request's language only. */
watch(locale, () => void refresh())

const tone = computed<Tone>(() => (payment.value ? TONES[payment.value.status] : 'waiting'))
const isNotFound = computed(() => !payment.value && error.value?.status === 404)
const rejectionReason = computed(() => {
  const last = payment.value?.receipts?.at(-1)
  return payment.value?.status === 'awaiting_receipt' && last?.status === 'rejected'
    ? (last.rejection_reason ?? '')
    : null
})
const summary = computed(() =>
  payment.value
    ? summarize(payment.value.items, payment.value.total, payment.value.fee)
    : { count: 0, subtotal: 0, vat: 0, total: 0 },
)

function detailsOf(current: Payment): DetailRow[] {
  const label = (key: string) => t(`shop.paymentResult.fields.${key}`)
  const rows: DetailRow[] = [
    {
      key: 'paymentReference',
      label: label('paymentReference'),
      text: current.reference,
      ltr: true,
    },
    {
      key: 'orderReference',
      label: label('orderReference'),
      text: current.order_reference,
      ltr: true,
    },
    { key: 'method', label: label('method'), text: t(METHOD_COPY[current.method]) },
    { key: 'total', label: label('total'), amount: amount(current.total) },
  ]
  if (current.status === 'short') {
    rows.push(
      { key: 'received', label: label('received'), amount: amount(current.received) },
      { key: 'remaining', label: label('remaining'), amount: amount(current.remaining) },
      {
        key: 'shortfallDeadline',
        label: label('shortfallDeadline'),
        text: formatDateTime(current.shortfall_deadline_at),
      },
    )
  }
  if (amount(current.refunded) > 0) {
    rows.push({ key: 'refunded', label: label('refunded'), amount: amount(current.refunded) })
  }
  if (current.status === 'pending' && current.hold_expires_at) {
    rows.push({
      key: 'holdExpiresAt',
      label: label('holdExpiresAt'),
      text: formatDateTime(current.hold_expires_at),
    })
  }
  if (current.status === 'awaiting_receipt' && current.pay_before) {
    rows.push({
      key: 'payBefore',
      label: label('payBefore'),
      text: formatDateTime(current.pay_before),
    })
  }
  if (current.status === 'paid' && current.paid_at) {
    rows.push({ key: 'paidAt', label: label('paidAt'), text: formatDateTime(current.paid_at) })
  }
  return rows.filter((row) => row.amount !== undefined || row.text)
}

const details = computed(() => (payment.value ? detailsOf(payment.value) : []))
</script>

<template>
  <CheckoutLayout :title="t('shop.paymentResult.title')" :back="{ name: 'orders' }">
    <ShopCard body-class="flex flex-col gap-6 px-6 py-8">
      <template v-if="payment">
        <div class="flex flex-col items-center gap-4 text-center">
          <span class="grid size-16 place-items-center rounded-full" :class="TONE_CLASSES[tone]">
            <component :is="TONE_ICONS[tone]" class="size-8" aria-hidden="true" />
          </span>
          <div class="flex max-w-[480px] flex-col gap-2" role="status" aria-live="polite">
            <h2 class="text-h3 text-ink">{{ payment.status_label }}</h2>
            <p class="text-body-md text-secondary">
              {{ t(`shop.paymentResult.descriptions.${payment.status}`) }}
            </p>
            <p
              v-if="payment.status === 'pending'"
              class="flex items-center justify-center gap-2 text-body-sm text-secondary"
            >
              <span
                class="size-4 animate-spin rounded-full border-2 border-current border-e-transparent"
                aria-hidden="true"
              />
              {{ t('shop.paymentResult.checking') }}
            </p>
          </div>
        </div>

        <p
          v-if="rejectionReason !== null"
          class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
          role="alert"
        >
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ t('shop.paymentResult.receiptRejected', { reason: rejectionReason }) }}
        </p>

        <dl class="flex flex-col gap-3 rounded-xl border border-line px-4 py-4">
          <SummaryRow v-for="row in details" :key="row.key" :label="row.label" :amount="row.amount">
            <bdi :dir="row.ltr ? 'ltr' : undefined" class="text-ink">{{ row.text }}</bdi>
          </SummaryRow>
        </dl>

        <div class="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <BaseButton
            v-if="payment.status === 'pending' && payment.redirect_url"
            :href="payment.redirect_url"
          >
            {{ t('shop.paymentResult.actions.completePayment') }}
          </BaseButton>
          <BaseButton
            v-else-if="payment.status === 'failed' || payment.status === 'expired'"
            :to="{ name: 'checkout-payment', query: { order: payment.order_reference } }"
          >
            {{ t('shop.paymentResult.actions.chooseAnother') }}
          </BaseButton>
          <BaseButton
            v-else-if="payment.status === 'awaiting_receipt' || payment.status === 'short'"
            :to="{ name: 'checkout-bank-transfer', query: { payment: payment.reference } }"
          >
            {{
              payment.status === 'short'
                ? t('shop.paymentResult.actions.uploadRemaining')
                : t('shop.paymentResult.actions.uploadReceipt')
            }}
          </BaseButton>
          <BaseButton v-else-if="payment.status === 'paid'" :to="{ name: 'orders' }">
            {{ t('shop.paymentResult.actions.viewOrders') }}
          </BaseButton>

          <BaseButton v-if="payment.status === 'paid'" variant="outline" :to="{ name: 'home' }">
            {{ t('shop.paymentResult.actions.continueShopping') }}
          </BaseButton>
          <BaseButton v-else variant="outline" :to="{ name: 'orders' }">
            {{ t('shop.paymentResult.actions.viewOrders') }}
          </BaseButton>
        </div>
      </template>

      <p v-else-if="isLoading" class="py-8 text-center text-body-md text-secondary" role="status">
        {{ t('shop.paymentResult.checking') }}
      </p>
      <div v-else class="flex flex-col items-center gap-4 py-8 text-center">
        <p class="text-h4 text-ink" role="alert">
          {{ isNotFound ? t('shop.paymentResult.notFound') : errorMessage(error) }}
        </p>
        <BaseButton v-if="isNotFound" :to="{ name: 'orders' }">
          {{ t('shop.payment.goToOrders') }}
        </BaseButton>
        <BaseButton v-else variant="outline" @click="refresh">
          {{ t('shop.payment.retry') }}
        </BaseButton>
      </div>
    </ShopCard>

    <template v-if="payment" #aside>
      <OrderSummary v-bind="summary" />
    </template>
  </CheckoutLayout>
</template>
