<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import { orderLink } from '@/components/orders/orderLink'
import BankTransferForm from '@/components/shop/BankTransferForm.vue'
import CheckoutLayout from '@/components/shop/CheckoutLayout.vue'
import OrderSummary from '@/components/shop/OrderSummary.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import ShopCard from '@/components/shop/ShopCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import {
  acceptsReceipt,
  fetchPayment,
  summarize,
  uploadReceipt,
  type Payment,
  type ReceiptUpload,
} from '@/services/api/payments'
import { amount } from '@/services/api/types'

/**
 * A bank transfer payment (`?payment=REFERENCE`, spec 009 §5): AutoX's account, the amount, the
 * payment code for the transfer note and the deadline, then the receipt. After a short transfer
 * (`short`) the same page asks for the rest («اعادة الدفع»). Once the receipt is in, or when the
 * payment no longer takes one, the payment's own page follows it. A payment the API sends without
 * AutoX's account (`bank: null`) says so instead of the form.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const reference = computed(() =>
  typeof route.query.payment === 'string' ? route.query.payment : '',
)
const state = ref<'loading' | 'ready' | 'missing' | 'error'>('loading')
const payment = ref<Payment | null>(null)
const loadError = ref('')
const isSubmitting = ref(false)
const submitError = ref('')
const fieldErrors = ref<Record<string, string[]>>({})
const isSentOpen = ref(false)

const isShort = computed(() => payment.value?.status === 'short')
const amountDue = computed(() => {
  const current = payment.value
  if (!current) {
    return 0
  }
  return isShort.value
    ? amount(current.remaining ?? String(amount(current.total) - amount(current.received)))
    : amount(current.total)
})
const deadline = computed(() =>
  formatDateTime(isShort.value ? payment.value?.shortfall_deadline_at : payment.value?.pay_before),
)
/** The admin turned the last receipt down: the payment waits for another one. */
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
const back = computed(() =>
  payment.value
    ? { name: 'checkout-payment', query: { order: payment.value.order_reference } }
    : { name: 'orders' },
)

function openResult(paymentReference: string): Promise<unknown> {
  return router.replace({ name: 'payment-result', params: { reference: paymentReference } })
}

async function load(): Promise<void> {
  if (!reference.value) {
    state.value = 'missing'
    return
  }
  state.value = 'loading'
  try {
    const next = await fetchPayment(reference.value)
    if (!acceptsReceipt(next)) {
      await openResult(next.reference)
      return
    }
    payment.value = next
    state.value = 'ready'
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      state.value = 'missing'
      return
    }
    loadError.value = errorMessage(error)
    state.value = 'error'
  }
}

async function upload(receipt: ReceiptUpload): Promise<void> {
  const current = payment.value
  if (!current || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  submitError.value = ''
  fieldErrors.value = {}
  try {
    const reply = await uploadReceipt(current.reference, receipt)
    payment.value = reply.data
    isSentOpen.value = true
  } catch (error) {
    if (error instanceof ApiError && error.code === 'not_accepting_receipts') {
      await openResult(current.reference)
      return
    }
    if (error instanceof ApiError) {
      fieldErrors.value = error.fieldErrors
    }
    // The reference and the date show theirs under their fields.
    const onFields = fieldErrors.value.transfer_reference || fieldErrors.value.transferred_on
    submitError.value =
      (error instanceof ApiError ? error.fieldErrors.file?.[0] : undefined) ??
      (onFields ? '' : errorMessage(error))
  } finally {
    isSubmitting.value = false
  }
}

/** «متابعة حالة الطلب», as the design: however the confirmation closes, the order follows. */
watch(isSentOpen, (isOpen, wasOpen) => {
  if (wasOpen && !isOpen && payment.value) {
    void router.push(orderLink(payment.value.order_reference))
  }
})

onMounted(load)
/** Leaving the page clears `?payment=` just before it unmounts: nothing to load then. */
watch(reference, (next) => {
  if (next) {
    void load()
  }
})
/** The bank's and the method's names come back in the request's language only. */
watch(locale, () => {
  if (state.value === 'ready') {
    void load()
  }
})
</script>

<template>
  <CheckoutLayout :title="t('shop.payment.title')" :strip-gap="235" :back="back">
    <template v-if="state === 'ready' && payment">
      <p
        v-if="isShort"
        class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-md text-ink"
        role="status"
      >
        <InfoIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
        {{ t('shop.bankTransfer.remainingNotice', { paid: payment.received }) }}
      </p>
      <p
        v-if="rejectionReason !== null"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ t('shop.paymentResult.receiptRejected', { reason: rejectionReason }) }}
      </p>
      <BankTransferForm
        v-if="payment.bank"
        :bank="payment.bank"
        :amount="amountDue"
        :payment-reference="payment.reference"
        :order-number="payment.order_reference"
        :pay-before="deadline"
        :submitting="isSubmitting"
        :error="submitError"
        :field-errors="fieldErrors"
        @submit="upload"
      />
      <p
        v-else
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ t('shop.bankTransfer.noBank') }}
      </p>
    </template>
    <ShopCard v-else body-class="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <p v-if="state === 'loading'" class="text-body-md text-secondary" role="status">
        {{ t('shop.paymentResult.checking') }}
      </p>
      <template v-else-if="state === 'missing'">
        <p class="text-h4 text-ink">{{ t('shop.bankTransfer.noPayment') }}</p>
        <BaseButton :to="{ name: 'orders' }">{{ t('shop.payment.goToOrders') }}</BaseButton>
      </template>
      <template v-else>
        <p class="flex items-center gap-2 text-body-md text-ink" role="alert">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ loadError }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('shop.payment.retry') }}</BaseButton>
      </template>
    </ShopCard>

    <template #aside>
      <OrderSummary v-bind="summary" />
    </template>
  </CheckoutLayout>

  <ResultDialog
    v-model:open="isSentOpen"
    :message="t('shop.bankTransfer.sent')"
    :action-label="t('shop.cart.trackOrder')"
    @action="isSentOpen = false"
  />
</template>
