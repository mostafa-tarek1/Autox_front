<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BankIcon from '@/assets/icons/bank--duotone-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import WalletIcon from '@/assets/icons/wallet-02--duotone-rounded.svg'
import madaLogo from '@/assets/images/shop/mada.webp'
import tabbyLogo from '@/assets/images/shop/tabby.webp'
import tamaraLogo from '@/assets/images/shop/tamara.webp'
import visaLogo from '@/assets/images/shop/visa.webp'
import CheckoutLayout from '@/components/shop/CheckoutLayout.vue'
import OrderSummary from '@/components/shop/OrderSummary.vue'
import PaymentConfirmDialog from '@/components/shop/PaymentConfirmDialog.vue'
import PaymentMethodOption from '@/components/shop/PaymentMethodOption.vue'
import ShopCard from '@/components/shop/ShopCard.vue'
import WalletPayDialog from '@/components/shop/WalletPayDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import { fetchCheckout, type OrderCheckout } from '@/services/api/orders'
import {
  fetchPaymentOptions,
  METHOD_COPY,
  openPayment,
  summarize,
  type PaymentMethodCode,
  type PaymentOption,
  type PaymentOptions,
} from '@/services/api/payments'
import { amount } from '@/services/api/types'

/**
 * Payment of an order (Figma 622:9608, spec 009): one the cart created from its in-stock lines, or
 * one whose availability the suppliers confirmed (`?order=REFERENCE`). The methods, their fees and
 * whether each can be used come from `payment-options`; nothing is reserved until a payment opens.
 *
 * - Wallet: paid at once, then the payment's page.
 * - mada, card, Tabby, Tamara: the browser goes to the provider's page (no card form here), which
 *   returns to `/payments/{reference}`.
 * - Bank transfer: the account details and the receipt upload.
 */
const METHOD_ORDER: PaymentMethodCode[] = [
  'wallet',
  'card',
  'mada',
  'tabby',
  'tamara',
  'bank_transfer',
]
const LOGOS: Partial<Record<PaymentMethodCode, string>> = {
  card: visaLogo,
  mada: madaLogo,
  tabby: tabbyLogo,
  tamara: tamaraLogo,
}

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()

const orderReference = computed(() =>
  typeof route.query.order === 'string' ? route.query.order : '',
)
const state = ref<'loading' | 'ready' | 'noOrder' | 'noItems' | 'error'>('loading')
const checkout = ref<OrderCheckout | null>(null)
const options = ref<PaymentOptions | null>(null)
/** The items asked about in `payment-options`: the same ones are paid. */
const payableIds = ref<number[]>([])
/** Why the page could not load, or why the last payment was refused. */
const notice = ref('')

const methods = computed(() =>
  [...(options.value?.methods ?? [])].sort(
    (a, b) => METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method),
  ),
)
const summary = computed(() =>
  options.value
    ? summarize(options.value.items, options.value.items_total)
    : { count: 0, subtotal: 0, vat: 0, total: 0 },
)
/** What stops the order from being paid besides having no items (an incomplete address). */
const blockers = computed(() =>
  checkout.value && !checkout.value.can_checkout
    ? checkout.value.blockers.filter((blocker) => blocker.code !== 'no_available_items')
    : [],
)

let loadCount = 0

async function load(): Promise<void> {
  const reference = orderReference.value
  if (!reference) {
    state.value = 'noOrder'
    return
  }
  const current = ++loadCount
  state.value = 'loading'
  try {
    const nextCheckout = await fetchCheckout(reference)
    const ids = nextCheckout.items.filter((item) => item.selected).map((item) => item.id)
    const nextOptions = ids.length ? await fetchPaymentOptions(reference, ids) : null
    if (current !== loadCount) {
      return
    }
    checkout.value = nextCheckout
    payableIds.value = ids
    options.value = nextOptions
    state.value = nextOptions ? 'ready' : 'noItems'
  } catch (error) {
    if (current !== loadCount) {
      return
    }
    if (error instanceof ApiError && error.status === 404) {
      state.value = 'noOrder'
      return
    }
    notice.value = errorMessage(error)
    state.value = 'error'
  }
}

/**
 * The card fee's rate («2.5%» in the design's note): the card option's `fee_percent`, or on older
 * servers its fee before VAT over the items. None while the options are loading or without a fee.
 */
const cardFeeRate = computed(() => {
  const card = options.value?.methods.find((option) => option.method === 'card')
  if (!card) {
    return 0
  }
  if (card.fee_percent !== undefined) {
    return Number(card.fee_percent) || 0
  }
  const itemsTotal = amount(options.value?.items_total)
  const fee = amount(card.fee)
  return fee > 0 && itemsTotal > 0 ? Math.round((fee / itemsTotal) * 1000) / 10 : 0
})

function hintFor(option: PaymentOption): string | undefined {
  if (!option.available) {
    return option.reason_message ?? undefined
  }
  const fee = amount(option.fee) + amount(option.fee_vat)
  return fee > 0 ? t('shop.payment.fee', { amount: fee.toFixed(2) }) : undefined
}

const selected = ref<PaymentMethodCode | null>(null)
const selectedOption = computed(
  () => methods.value.find((option) => option.method === selected.value) ?? null,
)
const isWalletOpen = ref(false)
const isConfirmOpen = ref(false)
/** Set from the first click until the answer: a payment is opened once. */
const isPaying = ref(false)
const payError = ref('')
const canRetry = ref(false)

/** The design has no "continue" button: picking a method opens its next step straight away. */
watch(selected, (method) => {
  payError.value = ''
  canRetry.value = false
  if (method === 'wallet') {
    isWalletOpen.value = true
  } else if (method) {
    isConfirmOpen.value = true
  }
})

/** Closing a dialog clears the choice so the same method can be picked again. */
watch([isWalletOpen, isConfirmOpen], (openStates) => {
  if (openStates.every((isOpen) => !isOpen)) {
    selected.value = null
  }
})

function closeDialogs(): void {
  isWalletOpen.value = false
  isConfirmOpen.value = false
}

async function pay(): Promise<void> {
  const option = selectedOption.value
  if (!option || !checkout.value || isPaying.value) {
    return
  }
  isPaying.value = true
  payError.value = ''
  canRetry.value = false
  notice.value = ''
  try {
    const payment = await openPayment(orderReference.value, {
      items: payableIds.value,
      method: option.method,
      address_id: checkout.value.shipping.address_id,
    })
    if (payment.status === 'pending' && payment.redirect_url) {
      // The button stays disabled until the browser has left for the provider's page.
      window.location.assign(payment.redirect_url)
      return
    }
    if (payment.method === 'bank_transfer') {
      await router.push({ name: 'checkout-bank-transfer', query: { payment: payment.reference } })
    } else {
      await router.push({ name: 'payment-result', params: { reference: payment.reference } })
    }
  } catch (error) {
    isPaying.value = false
    if (error instanceof ApiError && error.code === 'provider_unavailable') {
      // Nothing was reserved: the same method can be tried again, or another one.
      payError.value = errorMessage(error)
      canRetry.value = true
      return
    }
    // Something changed meanwhile (an item lapsed, a limit, the balance, the address): say why and
    // read the order and its methods again.
    closeDialogs()
    await load()
    notice.value = errorMessage(error)
  }
}

/** Back from the provider's page, the browser may restore this page as it was left. */
function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted) {
    isPaying.value = false
    closeDialogs()
    void load()
  }
}

onMounted(() => {
  window.addEventListener('pageshow', onPageShow)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('pageshow', onPageShow))

/** Method names and reasons come back in the request's language only. */
watch(locale, () => {
  if (state.value !== 'noOrder') {
    void load()
  }
})
/** Leaving the page clears `?order=` just before it unmounts: nothing to load then. */
watch(orderReference, (next) => {
  if (next) {
    notice.value = ''
    void load()
  }
})
</script>

<template>
  <CheckoutLayout :title="t('shop.payment.title')" :back="{ name: 'orders' }">
    <ShopCard body-class="flex flex-col gap-4 px-6 pt-4 pb-6" header-class="py-3.5">
      <template #header>
        <h2 id="payment-methods-title" class="text-h3 text-black">
          {{ t('shop.payment.chooseMethod') }}
        </h2>
        <p
          v-if="cardFeeRate"
          class="flex items-center gap-1 rounded-lg bg-orange/10 p-2 text-body-sm text-ink"
        >
          <AlertIcon class="size-4 shrink-0 text-orange" aria-hidden="true" />
          {{ t('shop.payment.cardFeeNote', { rate: cardFeeRate }) }}
        </p>
      </template>

      <p
        v-if="notice"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ notice }}
      </p>
      <p
        v-for="blocker in blockers"
        :key="blocker.code"
        class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <InfoIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
        {{ blocker.message }}
      </p>

      <p
        v-if="state === 'loading'"
        class="py-8 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('shop.payment.loading') }}
      </p>
      <div
        v-else-if="state === 'noOrder' || state === 'noItems'"
        class="flex flex-col items-center gap-4 py-12 text-center"
      >
        <p class="text-h4 text-ink">
          {{ state === 'noOrder' ? t('shop.payment.noOrder') : t('shop.payment.noItems') }}
        </p>
        <BaseButton :to="{ name: 'orders' }">{{ t('shop.payment.goToOrders') }}</BaseButton>
      </div>
      <div v-else-if="state === 'error'" class="flex justify-center py-6">
        <BaseButton variant="outline" @click="load">{{ t('shop.payment.retry') }}</BaseButton>
      </div>
      <fieldset
        v-else
        class="flex flex-col gap-3"
        aria-labelledby="payment-methods-title"
        :disabled="isPaying"
      >
        <PaymentMethodOption
          v-for="option in methods"
          :key="option.method"
          v-model="selected"
          name="payment-method"
          :value="option.method"
          :logo="LOGOS[option.method]"
          :label="t(METHOD_COPY[option.method])"
          :disabled="!option.available || blockers.length > 0"
          :hint="hintFor(option)"
        >
          <template #icon>
            <WalletIcon v-if="option.method === 'wallet'" class="size-7" aria-hidden="true" />
            <BankIcon v-else class="size-7" aria-hidden="true" />
          </template>
        </PaymentMethodOption>
      </fieldset>
    </ShopCard>

    <template #aside>
      <OrderSummary v-bind="summary" />
    </template>
  </CheckoutLayout>

  <WalletPayDialog
    v-model:open="isWalletOpen"
    :balance="amount(options?.wallet_balance)"
    :amount="amount(selectedOption?.total)"
    :loading="isPaying"
    :error="payError"
    @pay="pay"
  />
  <PaymentConfirmDialog
    v-model:open="isConfirmOpen"
    :option="selectedOption"
    :items-total="options?.items_total ?? '0'"
    :loading="isPaying"
    :error="payError"
    :can-retry="canRetry"
    @confirm="pay"
  />
</template>
