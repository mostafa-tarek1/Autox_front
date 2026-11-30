import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { paymentSummary } from '@/mocks/shop'
import { useCartStore } from '@/stores/cart'

/**
 * What the payment screens charge: an order from the orders list (`?order=`), or the cart's
 * in-stock lines bought straight away. Once a direct purchase is paid, its lines leave the cart and
 * the rest wait there for an availability request.
 */
export function useCheckoutSummary() {
  const route = useRoute()
  const cart = useCartStore()

  const orderId = computed(() => (typeof route.query.order === 'string' ? route.query.order : null))
  const summary = computed(() => (orderId.value ? paymentSummary : cart.directPurchase))

  function settle(): void {
    if (!orderId.value) {
      cart.removeInStock()
    }
  }

  return { orderId, summary, settle }
}
