<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import CartIcon from '@/assets/icons/shopping-cart-01--duotone-rounded.svg'
import { defaultAddress, useAccountState } from '@/components/account/useAccountState'
import CartSupplierGroup from '@/components/shop/CartSupplierGroup.vue'
import CheckoutLayout from '@/components/shop/CheckoutLayout.vue'
import DeliveryAddressCard from '@/components/shop/DeliveryAddressCard.vue'
import OrderSummary from '@/components/shop/OrderSummary.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import ShopCard from '@/components/shop/ShopCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useCartStore } from '@/stores/cart'

const { t } = useI18n()
const router = useRouter()
const cart = useCartStore()
const { items, groups, itemsCount, subtotal, vat, total, stock, isBlocked } = storeToRefs(cart)
const { state: account } = useAccountState()

const showAddressError = ref(false)
const isSentDialogOpen = ref(false)
const isPartialDialogOpen = ref(false)
/** Set when a purchase was refused because the stock changed; the cart shows the new state. */
const isStockChanged = ref(false)

/** Opening the cart reads it again (`GET cart`): an offer may have been stopped since. */
onMounted(() => cart.refresh())

/** Button label per stock state (Figma cart 192:3055, "shopping cart 2" and "shopping cart 3"). */
const actionLabel = computed(() => {
  if (stock.value === 'all') {
    return t('shop.cart.checkout')
  }
  return stock.value === 'none' ? t('shop.cart.requestAvailability') : t('shop.cart.payAvailable')
})

/**
 * Blocked while a line is no longer available (the cart says so and the button is disabled).
 * Needs a saved delivery address first (the card asks for it when there is none), then (C-253):
 * - Everything in stock: the order is created at once, then paid.
 * - Nothing in stock: the lines go to their suppliers to confirm availability; each answers in the
 *   orders list, where the buyer pays the confirmed parts.
 * - A mix: a notice that the unconfirmed parts stay in the cart, then the in-stock ones become an
 *   order that is paid; the rest wait in the cart for their availability request.
 */
async function submit(): Promise<void> {
  if (isBlocked.value) {
    return
  }
  if (!defaultAddress(account.addresses)) {
    showAddressError.value = true
    await nextTick()
    document.getElementById('delivery-address')?.scrollIntoView({ behavior: 'smooth' })
    return
  }
  if (stock.value === 'all') {
    buyInStock()
  } else if (stock.value === 'none') {
    isSentDialogOpen.value = cart.requestAvailability().status === 'sent'
  } else {
    isPartialDialogOpen.value = true
  }
}

/**
 * Creates the order from the in-stock lines (`POST cart/purchases`) and opens its payment. If the
 * stock changed meanwhile nothing is bought: the cart shows which lines now need confirmation. If
 * a line became unavailable nothing is bought either: it is marked and blocks the cart.
 */
function buyInStock(): void {
  const result = cart.purchaseInStock()
  if (result.status === 'created') {
    isStockChanged.value = false
    router.push({ name: 'checkout-payment', query: { order: result.orderId } })
    return
  }
  isStockChanged.value = result.status === 'stockChanged'
}

function continueToPayment(): void {
  isPartialDialogOpen.value = false
  buyInStock()
}

function trackOrder(): void {
  isSentDialogOpen.value = false
  router.push({ name: 'orders' })
}
</script>

<template>
  <CheckoutLayout :title="t('shop.cart.title')" :strip-gap="81">
    <ShopCard :title="t('shop.cart.orders')" body-class="flex flex-col gap-4 p-6">
      <div v-if="!items.length" class="flex flex-col items-center gap-4 py-12 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-surface text-primary">
          <CartIcon class="size-8" aria-hidden="true" />
        </span>
        <p class="text-h4 text-ink">{{ t('shop.cart.empty') }}</p>
        <p class="text-body-md text-secondary">{{ t('shop.cart.emptyHint') }}</p>
        <BaseButton :to="{ name: 'home' }">{{ t('shop.cart.browse') }}</BaseButton>
      </div>
      <template v-else>
        <p
          v-if="isBlocked"
          class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
          role="alert"
        >
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ t('shop.cart.unavailableItems') }}
        </p>
        <p
          v-if="isStockChanged"
          class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-md text-ink"
          role="alert"
        >
          <InfoIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
          {{ t('shop.cart.stockChanged') }}
        </p>
        <CartSupplierGroup
          v-for="group in groups"
          :key="group.position"
          :group="group"
          @quantity="(id, value) => cart.setQuantity(id, value)"
          @remove="(id) => cart.remove(id)"
        />
      </template>
    </ShopCard>

    <DeliveryAddressCard v-if="items.length" :show-error="showAddressError" />

    <template #aside>
      <OrderSummary :count="itemsCount" :subtotal="subtotal" :vat="vat" :total="total">
        <p
          v-if="isBlocked"
          class="flex items-center justify-center gap-1 rounded-full bg-error/10 px-2 py-1 text-center text-sm leading-4 text-error"
        >
          <AlertIcon class="size-3.5 shrink-0" aria-hidden="true" />
          {{ t('shop.cart.removeUnavailable') }}
        </p>
        <p
          v-else-if="stock === 'some'"
          class="flex items-center justify-center gap-1 rounded-full bg-orange/10 px-2 py-1 text-center text-sm leading-4 text-orange"
        >
          <InfoIcon class="size-3.5 shrink-0" aria-hidden="true" />
          {{ t('shop.cart.someNeedConfirmation') }}
        </p>
        <BaseButton block :disabled="!items.length || isBlocked" @click="submit">
          {{ actionLabel }}
        </BaseButton>
      </OrderSummary>
    </template>
  </CheckoutLayout>

  <ResultDialog
    v-model:open="isSentDialogOpen"
    :message="t('shop.cart.sentToSuppliers')"
    :action-label="t('shop.cart.trackOrder')"
    @action="trackOrder"
  />
  <ResultDialog
    v-model:open="isPartialDialogOpen"
    tone="warning"
    :message="t('shop.cart.partialNotice')"
    :action-label="t('shop.cart.continueToPayment')"
    @action="continueToPayment"
  />
</template>
