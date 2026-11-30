import type { RouteRecordRaw } from 'vue-router'

import { DefaultLayout } from '@/router/layouts'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: DefaultLayout,
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('@/views/HomeView.vue'),
        meta: { title: 'home', nav: 'home', featureStrip: true, signedIn: 'trader' },
      },
      {
        path: 'offers',
        name: 'offers',
        component: () => import('@/views/OffersView.vue'),
        meta: { title: 'offers', nav: 'offers', featureStrip: true, signedIn: 'trader' },
      },
    ],
  },
]

export default routes
