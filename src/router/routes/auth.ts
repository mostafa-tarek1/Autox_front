import type { RouteRecordRaw } from 'vue-router'

import { AuthLayout } from '@/router/layouts'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        name: 'login',
        component: () => import('@/views/auth/LoginView.vue'),
        meta: { title: 'login' },
      },
      {
        path: 'register',
        name: 'register',
        component: () => import('@/views/auth/RegisterView.vue'),
        meta: { title: 'register', authBannerGap: 20 },
      },
      {
        path: 'verify',
        name: 'verify-otp',
        component: () => import('@/views/auth/VerifyOtpView.vue'),
        meta: { title: 'verifyOtp' },
      },
      {
        path: 'pending-approval',
        name: 'pending-approval',
        component: () => import('@/views/auth/PendingApprovalView.vue'),
        meta: { title: 'pendingApproval' },
      },
      {
        path: 'account-rejected',
        name: 'account-rejected',
        component: () => import('@/views/auth/AccountRejectedView.vue'),
        meta: { title: 'accountRejected', authBannerGap: 45 },
      },
      {
        path: 'account-rejected/resubmit',
        name: 'account-resubmit',
        component: () => import('@/views/auth/RegisterView.vue'),
        props: { resubmit: true },
        meta: { title: 'accountResubmit', authBannerGap: 20 },
      },
      {
        path: 'account-suspended',
        name: 'account-suspended',
        component: () => import('@/views/auth/AccountSuspendedView.vue'),
        meta: { title: 'accountSuspended' },
      },
      /**
       * Supplier sign-in (spec 004 §الدخول): the design has no screen of its own, so the trader's
       * phone and code screens are reused as they look, on the supplier's endpoints and session.
       */
      {
        path: 'dashboard/login',
        name: 'supplier-login',
        component: () => import('@/views/auth/LoginView.vue'),
        props: { session: 'supplier' },
        meta: { title: 'login' },
      },
      {
        path: 'dashboard/verify',
        name: 'supplier-verify',
        component: () => import('@/views/auth/VerifyOtpView.vue'),
        props: { session: 'supplier' },
        meta: { title: 'verifyOtp' },
      },
    ],
  },
]

export default routes
