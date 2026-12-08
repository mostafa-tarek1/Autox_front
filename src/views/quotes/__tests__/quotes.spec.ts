import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { Rfq, RfqListEntry } from '@/services/api/rfqs'
import QuotesView from '@/views/quotes/QuotesView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

function rfq(version: number, totalHalalas: number): Rfq {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'quoting_closed',
    status_label: 'بانتظار القبول',
    response_deadline_at: '2026-11-23T09:00:00Z',
    valid_until: '2026-11-25T09:00:00Z',
    created_at: '2026-11-22T09:00:00Z',
    cancelled_at: null,
    closed_at: null,
    order_reference: null,
    can_accept: true,
    can_cancel: true,
    items: [{ part_id: 12, part_number: '81110-06A40', part_name: 'فانوس كامري', quantity: 3 }],
    offers: [
      {
        label: 'المورد 2',
        label_position: 2,
        accepted: false,
        version,
        subtotal_halalas: 0,
        vat_halalas: 0,
        total_halalas: totalHalalas,
        quoted_at: '2026-11-22T11:30:00Z',
        lines: [],
      },
    ],
  }
}

async function mountQuotes(accept: (request: RecordedRequest) => FakeReply) {
  let current = rfq(1, 182180)
  const server = useFakeApi((request) => {
    if (request.path === 'rfqs?page=1') {
      return {
        data: {
          rfqs: [{ reference: 'K7M2Q9XH4P' }],
          meta: { current_page: 1, last_page: 1, total: 1 },
        },
      }
    }
    if (request.path === 'rfqs/K7M2Q9XH4P') {
      return { data: current }
    }
    if (request.path === 'rfqs/K7M2Q9XH4P/offers/2/accept') {
      const reply = accept(request)
      if (reply.status === 409) {
        current = rfq(2, 175000)
      }
      return reply
    }
    return { status: 404 }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/quotes', name: 'quotes', component: QuotesView },
      { path: '/quotes/request', name: 'quote-request', component: Page },
      { path: '/orders/:id', name: 'order-details', component: Page },
      { path: '/checkout/payment', name: 'checkout-payment', component: Page },
    ],
  })
  await router.replace('/quotes')
  const wrapper = mount(QuotesView, {
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, router }
}

function button(label: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === label,
  )
  if (!found) {
    throw new Error(`No button «${label}»`)
  }
  return found
}

describe('quotation requests list', () => {
  it('shows a changed offer again instead of accepting it, then accepts the new version', async () => {
    const versions: unknown[] = []
    const { router } = await mountQuotes((request) => {
      versions.push((request.body as { version: number }).version)
      return versions.length === 1
        ? {
            status: 409,
            message: 'عدّل المورد عرضه بعد أن اطلعت عليه.',
            data: { code: 'offer_changed' },
          }
        : { data: { order_reference: 'XKC9B2JR3E', rfq: rfq(2, 175000) } }
    })

    button('رؤية العروض').click()
    await flushPromises()
    button('قبول').click()
    await flushPromises()

    expect(document.body.textContent).toContain('عدّل المورد عرضه بعد أن اطلعت عليه.')
    expect(document.body.textContent).toContain('1,750')
    expect(router.currentRoute.value.name).toBe('quotes')

    button('قبول').click()
    await flushPromises()

    expect(versions).toEqual([1, 2])
    expect(router.currentRoute.value.fullPath).toBe('/checkout/payment?order=XKC9B2JR3E')
  })

  it('shows requests without offers from the list, and reads only the ones with offers', async () => {
    const part = {
      part_id: 30,
      part_number: '54500-AA100',
      part_name: 'مقص أمامي',
      type: 'original' as const,
      type_label: 'أصلي',
      brand: 'هيونداي',
      origin: 'كوريا الجنوبية',
      quantity: 2,
    }
    const waiting: RfqListEntry = {
      reference: 'P3W8N6TQ2R',
      status: 'open',
      status_label: 'مفتوح',
      items_count: 1,
      offers_count: 0,
      items: [part],
      response_deadline_at: '2026-11-23T09:00:00Z',
      valid_until: '2026-11-25T09:00:00Z',
      created_at: '2026-11-22T09:00:00Z',
    }
    const { requests } = useFakeApi((request) => {
      if (request.path === 'rfqs?page=1') {
        return {
          data: {
            rfqs: [waiting, { ...waiting, reference: 'K7M2Q9XH4P', offers_count: 1 }],
            meta: { current_page: 1, last_page: 1, total: 2 },
          },
        }
      }
      if (request.path === 'rfqs/K7M2Q9XH4P') {
        return { data: rfq(1, 182180) }
      }
      return { status: 404 }
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: Page },
        { path: '/quotes', name: 'quotes', component: QuotesView },
        { path: '/quotes/request', name: 'quote-request', component: Page },
        { path: '/orders/:id', name: 'order-details', component: Page },
      ],
    })
    await router.replace('/quotes')
    const wrapper = mount(QuotesView, { global: { plugins: [router, i18n, createPinia()] } })
    mounted.push(wrapper)
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual(['rfqs?page=1', 'rfqs/K7M2Q9XH4P'])
    const first = wrapper.findAll('article')[0]!
    expect(first.text()).toContain('بانتظار تقديم عروض')
    expect(first.text()).toContain('54500-AA100 · أصلي · كوريا الجنوبية')
    expect(first.find('button[aria-label="إلغاء الطلب"]').exists()).toBe(true)
  })
})
