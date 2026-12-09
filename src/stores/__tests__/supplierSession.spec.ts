import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { supplierNotificationKind } from '@/services/api/notifications'
import { TOKEN_STORAGE_KEY, useAuthStore } from '@/stores/auth'
import {
  readStoredSupplierToken,
  SUPPLIER_TOKEN_STORAGE_KEY,
  useSupplierSessionStore,
} from '@/stores/supplierSession'
import DashboardSuspendedView from '@/views/dashboard/DashboardSuspendedView.vue'

/** An unsigned JWT signed in at `iat` that expires at `exp` (seconds). */
function jwt(iat: number, exp: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${encode({ alg: 'HS256' })}.${encode({ sub: 4, iat, exp })}.signature`
}

const DAY = 24 * 60 * 60

describe('supplier session', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it("keeps its token apart from the trader's, renewable for two weeks from the sign-in", () => {
    const now = Date.UTC(2026, 11, 9, 10)
    const token = jwt(now / 1000, now / 1000 + 3600)
    useAuthStore().startSession('trader-token')
    useSupplierSessionStore().startSession(token)

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('trader-token')
    expect(readStoredSupplierToken(now)).toBe(token)
    // Expired, but still a session: the API client renews it (spec 025 §1).
    expect(readStoredSupplierToken(now + 3601 * 1000)).toBe(token)
    expect(readStoredSupplierToken(now + 14 * DAY * 1000 + 1000)).toBeNull()

    useSupplierSessionStore().clear()
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('trader-token')
  })

  it('signs out locally even when the server refuses (suspended)', async () => {
    const { requests } = useFakeApi(() => ({
      status: 403,
      data: { status: 'suspended', status_reason: null },
    }))
    const session = useSupplierSessionStore()
    session.startSession('supplier-token')

    await session.signOut()

    expect(requests[0]!.path).toBe('supplier/auth/sign-out')
    expect(requests[0]!.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(session.isSignedIn).toBe(false)
    expect(readStoredSupplierToken()).toBeNull()
  })

  it('gives each supplier event the design icon of what it is about', () => {
    expect(supplierNotificationKind('rfq_request')).toBe('quoteRequest')
    expect(supplierNotificationKind('rfq_closed')).toBe('quoteRequest')
    expect(supplierNotificationKind('availability_request')).toBe('newOrder')
    expect(supplierNotificationKind('order_paid')).toBe('newOrder')
    expect(supplierNotificationKind('supplier_items_cancelled')).toBe('newOrder')
    expect(supplierNotificationKind('withdrawal_approved')).toBe('payout')
    expect(supplierNotificationKind('supplier_withdrawals_held')).toBe('payout')
    expect(supplierNotificationKind('supplier_part_approved')).toBe('availabilityConfirmed')
    expect(supplierNotificationKind(undefined)).toBe('availabilityConfirmed')
  })
})

describe('suspended supplier screen', () => {
  async function mountSuspended(state: Record<string, string | null>) {
    const Page = defineComponent({ render: () => null })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/dashboard', name: 'dashboard', component: Page },
        { path: '/dashboard/suspended', name: 'dashboard-suspended', component: Page },
      ],
    })
    await router.push({ name: 'dashboard-suspended', state })
    useFakeApi(() => ({ status: 404 }))
    const wrapper = mount(DashboardSuspendedView, {
      global: { plugins: [router, i18n, createPinia()] },
    })
    await flushPromises()
    return wrapper
  }

  it("shows the admin's reason", async () => {
    const wrapper = await mountSuspended({ reason: 'مستندات منتهية' })

    expect(wrapper.text()).toContain('سبب الايقاف:')
    expect(wrapper.text()).toContain('مستندات منتهية')
    wrapper.unmount()
  })

  it('is as designed without one', async () => {
    const wrapper = await mountSuspended({ reason: null })

    expect(wrapper.text()).not.toContain('سبب الايقاف:')
    wrapper.unmount()
  })
})
