<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import BankTransferForm from '@/components/shop/BankTransferForm.vue'
import CheckoutLayout from '@/components/shop/CheckoutLayout.vue'
import OrderSummary from '@/components/shop/OrderSummary.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import { useCheckoutSummary } from '@/components/shop/useCheckoutSummary'
import { bankAccount, paymentOrderNumber, paymentReference, shortPayment } from '@/mocks/shop'

/**
 * Payment by bank transfer. `?remaining=1` is "اعادة الدفع" after a short transfer: another
 * transfer and receipt for what is left, without choosing a payment method again.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { summary, settle } = useCheckoutSummary()
const isSentDialogOpen = ref(false)

const isRemaining = computed(() => route.query.remaining === '1')
const amount = computed(() => (isRemaining.value ? shortPayment.remaining : summary.value.total))

function trackOrder(): void {
  isSentDialogOpen.value = false
  settle()
  router.push({ name: 'orders' })
}
</script>

<template>
  <CheckoutLayout :title="t('shop.payment.title')" :strip-gap="235">
    <p
      v-if="isRemaining"
      class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-md text-ink"
      role="status"
    >
      <InfoIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
      {{ t('shop.bankTransfer.remainingNotice', { paid: shortPayment.paid }) }}
    </p>
    <BankTransferForm
      :account="bankAccount"
      :amount="amount"
      :payment-reference="paymentReference"
      :order-number="paymentOrderNumber"
      @submitted="isSentDialogOpen = true"
    />

    <template #aside>
      <OrderSummary v-bind="summary" />
    </template>
  </CheckoutLayout>

  <ResultDialog
    v-model:open="isSentDialogOpen"
    :message="t('shop.bankTransfer.sent')"
    :action-label="t('shop.cart.trackOrder')"
    @action="trackOrder"
  />
</template>
