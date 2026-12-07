import type { RouteRecordRaw } from 'vue-router'

import { DefaultLayout } from '@/router/layouts'

/**
 * Cart and checkout. Parts in stock go straight to payment; the rest are sent to their suppliers
 * to confirm availability, and confirmed orders are paid later from the orders list ("ادفع الآن")
 * → payment → the provider's page or the bank transfer → the payment's status page.
 */
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: DefaultLayout,
    children: [
      {
        path: 'cart',
        name: 'cart',
        component: () => import('@/views/shop/CartView.vue'),
        meta: { title: 'cart', signedIn: 'trader', featureStrip: true },
      },
      {
        path: 'checkout',
        redirect: { name: 'checkout-payment' },
        children: [
          {
            path: 'payment',
            name: 'checkout-payment',
            component: () => import('@/views/shop/PaymentView.vue'),
            meta: {
              title: 'checkoutPayment',
              signedIn: 'trader',
              nav: 'orders',
              featureStrip: true,
            },
          },
          {
            path: 'payment/bank-transfer',
            name: 'checkout-bank-transfer',
            component: () => import('@/views/shop/BankTransferView.vue'),
            meta: {
              title: 'checkoutBankTransfer',
              signedIn: 'trader',
              nav: 'orders',
              featureStrip: true,
            },
          },
        ],
      },
      {
        /**
         * Where the payment provider returns the trader, and where the payment's notifications
         * lead. Not pre-rendered: the static host serves its client-rendered fallback page.
         */
        path: 'payments/:reference',
        name: 'payment-result',
        component: () => import('@/views/shop/PaymentResultView.vue'),
        meta: { title: 'paymentResult', signedIn: 'trader', nav: 'orders', featureStrip: true },
      },
    ],
  },
]

/** Component gallery for visual comparison with Figma; never part of a production build. */
if (import.meta.env.DEV) {
  routes.push({
    path: '/__preview/shop',
    name: 'shop-preview',
    component: () => import('@/views/shop/ShopPreviewView.vue'),
  })
}

export default routes
