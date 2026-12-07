import type { RouteRecordRaw } from 'vue-router'

import { DefaultLayout } from '@/router/layouts'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: DefaultLayout,
    children: [
      {
        path: 'orders',
        name: 'orders',
        component: () => import('@/views/orders/OrdersView.vue'),
        meta: { title: 'orders', signedIn: 'trader', nav: 'orders', footerGap: 115 },
      },
      {
        path: 'orders/:id',
        name: 'order-details',
        component: () => import('@/views/orders/OrderDetailsView.vue'),
        props: true,
        meta: { title: 'orderDetails', signedIn: 'trader', nav: 'orders', footerGap: 261 },
      },
      {
        path: 'orders/:id/return',
        name: 'order-return',
        component: () => import('@/views/orders/ReturnRequestView.vue'),
        props: true,
        meta: { title: 'returnRequest', signedIn: 'trader', nav: 'orders', footerGap: 149 },
      },
      {
        path: 'returns',
        name: 'returns',
        component: () => import('@/views/orders/ReturnsView.vue'),
        meta: { title: 'returns', signedIn: 'trader', nav: 'orders', footerGap: 93 },
      },
    ],
  },
]

export default routes
