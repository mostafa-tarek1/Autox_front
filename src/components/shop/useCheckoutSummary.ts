import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { findDirectOrder } from '@/mocks/orders'
import { paymentOrderNumber, paymentSummary } from '@/mocks/shop'

/**
 * The order the payment screens charge (`?order=`): one bought straight from the cart, or one from
 * the orders list. Payment is always for an order; the cart creates it first (spec 020).
 */
export function useCheckoutSummary() {
  const route = useRoute()

  const orderId = computed(() => (typeof route.query.order === 'string' ? route.query.order : null))
  const directOrder = computed(() => (orderId.value ? findDirectOrder(orderId.value) : undefined))
  const summary = computed(() => directOrder.value?.summary ?? paymentSummary)
  const orderNumber = computed(() => directOrder.value?.number ?? paymentOrderNumber)

  return { orderId, summary, orderNumber }
}
