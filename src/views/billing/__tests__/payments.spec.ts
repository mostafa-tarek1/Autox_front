import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { PaymentListEntry } from '@/services/api/payments'
import PaymentsView from '@/views/billing/PaymentsView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function listed(orderReference: string): PaymentListEntry {
  return {
    reference: `P${orderReference}`,
    order_reference: orderReference,
    method: 'wallet',
    method_label: 'المحفظة',
    status: 'paid',
    status_label: 'مدفوع',
    items_count: 1,
    total: '101.20',
    received: '101.20',
    remaining: null,
    receipt: null,
    created_at: '2026-12-08T06:39:18Z',
    paid_at: '2026-12-08T06:39:18Z',
  }
}

const summary = { total_paid: '7354.99', pending_amount: '501.40', paid_payments_count: 18 }

async function mountPayments() {
  const server = useFakeApi((request) => {
    if (!request.path.startsWith('payments?')) {
      return { status: 404 }
    }
    const search = request.url.searchParams.get('search')
    const payments = search
      ? [listed('HKG997X32V')].filter((entry) => entry.order_reference.includes(search))
      : [listed('WW77832EV5'), listed('HKG997X32V')]
    return {
      data: {
        payments,
        summary,
        meta: {
          current_page: Number(request.url.searchParams.get('page')),
          last_page: search ? 1 : 2,
          total: payments.length,
        },
      },
    }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/payments', name: 'payments', component: PaymentsView },
      { path: '/orders', name: 'orders', component: Page },
    ],
  })
  await router.replace('/payments')
  const wrapper = mount(PaymentsView, { global: { plugins: [router, i18n, createPinia()] } })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

function orderNumbers(wrapper: VueWrapper): string[] {
  return wrapper.findAll('article [dir="ltr"]').map((number) => number.text())
}

describe('المدفوعات', () => {
  it('fills the three cards from the summary the API sends', async () => {
    const { wrapper } = await mountPayments()
    const cards = wrapper.get('section[aria-label]').text()

    expect(cards).toContain('7,354.99')
    expect(cards).toContain('501.4')
    expect(cards).toContain('18')
    expect(orderNumbers(wrapper)).toEqual(['#WW77832EV5', '#HKG997X32V'])
    // No order page in the design: «تفاصيل الطلب» opens the order in «الطلبات».
    const details = wrapper.findAll('a').find((link) => link.text() === 'تفاصيل الطلب')
    expect(details?.attributes('href')).toBe('/orders?order=WW77832EV5')
  })

  it('asks the API for the order number once typing stops, from the first page', async () => {
    const { wrapper, requests } = await mountPayments()
    await wrapper.findAll('nav button').find((button) => button.text() === '2')?.trigger('click')
    await flushPromises()
    vi.useFakeTimers()

    await wrapper.get('input[type="search"]').setValue('#hkg9')
    await wrapper.get('input[type="search"]').setValue('#HKG9')
    vi.advanceTimersByTime(300)
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual([
      'payments?page=1',
      'payments?page=2',
      'payments?search=HKG9&page=1',
    ])
    expect(orderNumbers(wrapper)).toEqual(['#HKG997X32V'])
  })

  it('says nothing matched when a search finds no payment', async () => {
    const { wrapper } = await mountPayments()
    vi.useFakeTimers()

    await wrapper.get('input[type="search"]').setValue('ZZZ')
    vi.advanceTimersByTime(300)
    await flushPromises()

    expect(orderNumbers(wrapper)).toEqual([])
    expect(wrapper.text()).toContain(i18n.global.t('billing.noResults'))
  })
})
