import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type {
  SupplierRfq,
  SupplierRfqItem,
  SupplierRfqListEntry,
} from '@/services/api/supplier/rfqs'
import QuoteOfferView from '@/views/dashboard/quotes/QuoteOfferView.vue'
import QuotesView from '@/views/dashboard/quotes/QuotesView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

async function mountView(
  component: typeof QuotesView | typeof QuoteOfferView,
  path: string,
  handler: (request: RecordedRequest) => FakeReply,
) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/quotes', name: 'dashboard-quotes', component: Page },
      { path: '/dashboard/quotes/:id/offer', name: 'dashboard-quote-offer', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(component, {
    attachTo: document.body,
    global: { plugins: [router, i18n, createPinia()] },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

const lamp: SupplierRfqItem = {
  rfq_item_id: 71,
  part_number: '81110-06A40',
  part_name: 'فانوس كامري',
  quantity: 3,
}
const pads: SupplierRfqItem = {
  rfq_item_id: 72,
  part_number: '04465-06080',
  part_name: 'فحمات أمامية',
  quantity: 1,
}

function entry(overrides: Partial<SupplierRfqListEntry> = {}): SupplierRfqListEntry {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'awaiting_reply',
    status_label: 'بانتظار ردك',
    withdrawn: false,
    items_count: 1,
    response_deadline_at: '2026-11-23T09:00:00.000000Z',
    valid_until: '2026-11-25T09:00:00.000000Z',
    quoted_at: null,
    can_quote: true,
    can_withdraw: false,
    ...overrides,
  }
}

function detail(overrides: Partial<SupplierRfq> = {}): SupplierRfq {
  return { ...entry(), items: [lamp], offer: null, ...overrides }
}

/** A standing offer of 432.17 a piece (1296.51 for the three). */
function quoted(overrides: Partial<SupplierRfq> = {}): SupplierRfq {
  return detail({
    status: 'replied',
    status_label: 'تم الرد',
    quoted_at: '2026-11-22T11:30:00.000000Z',
    can_withdraw: true,
    offer: {
      version: 1,
      quoted_at: '2026-11-22T11:30:00.000000Z',
      lines: [
        {
          rfq_item_id: 71,
          quantity: 3,
          unit_price_halalas: 43217,
          unit_vat_halalas: 6483,
          unit_total_halalas: 49700,
          unit_commission_halalas: 2161,
          unit_net_halalas: 41056,
        },
      ],
      subtotal_halalas: 129651,
      vat_halalas: 19449,
      total_halalas: 149100,
      commission_halalas: 6483,
      net_halalas: 123168,
      commission_bps: 500,
    },
    ...overrides,
  })
}

function page(rfqs: SupplierRfqListEntry[], current = 1, last = 1, total = rfqs.length) {
  return { data: { rfqs, meta: { current_page: current, last_page: last, total } } }
}

/** The price fields, one per requested part, in the parts' order. */
const priceInputs = (wrapper: VueWrapper) => wrapper.findAll('input[inputmode="decimal"]')
const offerInput = (wrapper: VueWrapper) => priceInputs(wrapper)[0]!
const posts = (requests: RecordedRequest[]) =>
  requests.filter((request) => request.method === 'POST')

describe('«العروض» (supplier quotes list)', () => {
  it('lists the requests and counts the accepted offers from the API', async () => {
    const { wrapper, requests } = await mountView(QuotesView, '/dashboard/quotes', (request) => {
      if (request.path === 'supplier/rfqs?status=won&page=1') {
        return page([], 1, 1, 7)
      }
      return page([entry(), entry({ reference: 'ABCDEFGH23', status: 'closed' })])
    })

    expect(requests.map((request) => request.path).sort()).toEqual([
      'supplier/rfqs?page=1',
      'supplier/rfqs?status=won&page=1',
    ])
    const tiles = wrapper.findAll('section')[0]!.text()
    expect(tiles).toContain('7')
    expect(tiles).toContain('—')
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('#K7M2Q9XH4P')
    expect(rows[1]!.text()).toContain('مغلق')
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('opens a request with its parts and the way to price it', async () => {
    const { wrapper } = await mountView(QuotesView, '/dashboard/quotes', (request) =>
      request.path === 'supplier/rfqs/K7M2Q9XH4P'
        ? { data: detail({ items: [lamp, pads] }) }
        : page([entry()]),
    )

    await wrapper.get('tbody button').trigger('click')
    await flushPromises()

    const drawer = document.body.querySelector('[role="dialog"]')!
    expect(drawer.textContent).toContain('طلب عرض سعر')
    expect(drawer.textContent).toContain('فانوس كامري')
    expect(drawer.textContent).toContain('04465-06080')
    expect(drawer.querySelector('a')?.getAttribute('href')).toBe(
      '/dashboard/quotes/K7M2Q9XH4P/offer',
    )
  })

  it('shows the offered price once the request is read, in the drawer and the row', async () => {
    const { wrapper } = await mountView(QuotesView, '/dashboard/quotes', (request) =>
      request.path === 'supplier/rfqs/K7M2Q9XH4P'
        ? { data: quoted({ status: 'won', can_quote: false, can_withdraw: false }) }
        : page([entry({ status: 'won', quoted_at: '2026-11-22T11:30:00.000000Z' })]),
    )
    expect(wrapper.get('tbody tr').text()).toContain('22/11/2026')

    await wrapper.get('tbody button').trigger('click')
    await flushPromises()

    const drawer = document.body.querySelector('[role="dialog"]')!
    expect(drawer.textContent).toContain('تفاصيل العرض')
    expect(drawer.textContent).toContain('تم قبول عرضك')
    expect(drawer.textContent).toContain('1296.51')
    expect(drawer.querySelector('a')).toBeNull()
    expect(wrapper.get('tbody tr').text()).toContain('1296.51')
  })

  it('reads the pages from the last one for «الاقدم»', async () => {
    const { wrapper, requests } = await mountView(QuotesView, '/dashboard/quotes', (request) => {
      if (request.path.includes('status=won')) {
        return page([], 1, 1, 0)
      }
      if (request.path === 'supplier/rfqs?page=3') {
        return page([entry({ reference: 'OLDER23456' }), entry({ reference: 'OLDEST2345' })], 3, 3)
      }
      return page([entry()], 1, 3, 41)
    })
    expect(wrapper.find('nav').exists()).toBe(true)

    await wrapper.findAll('[aria-haspopup="menu"]')[0]!.trigger('click')
    const oldest = [...document.body.querySelectorAll('[role="menuitem"]')].find((item) =>
      item.textContent?.includes('الاقدم'),
    ) as HTMLElement
    oldest.click()
    await flushPromises()

    expect(requests.at(-1)!.path).toBe('supplier/rfqs?page=3')
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('OLDEST2345')
    expect(rows[1]!.text()).toContain('OLDER23456')
  })

  it('says what failed and reads the list again on «إعادة المحاولة»', async () => {
    let fail = true
    const { wrapper } = await mountView(QuotesView, '/dashboard/quotes', () =>
      fail ? { status: 500, message: 'خطأ في الخادم' } : page([entry()]),
    )
    expect(wrapper.get('[role="alert"]').text()).toContain('خطأ في الخادم')

    fail = false
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })
})

describe('pricing a request (QuoteOfferView)', () => {
  const path = '/dashboard/quotes/K7M2Q9XH4P/offer'

  it('sends the price of one piece for every part, in halalas, and adds up the total', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? { data: quoted() }
        : { data: detail({ items: [lamp, pads], items_count: 2 }) },
    )
    expect(wrapper.text()).toContain('فانوس كامري')
    expect(wrapper.text()).toContain('عدد: 3')
    expect(priceInputs(wrapper)).toHaveLength(2)

    await priceInputs(wrapper)[0]!.setValue('432.17')
    await priceInputs(wrapper)[1]!.setValue('150')
    // 432.17 × 3 + 150 × 1, before VAT.
    expect(wrapper.get('output').text()).toContain('1,446.51')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(posts(requests)).toHaveLength(1)
    expect(posts(requests)[0]!.path).toBe('supplier/rfqs/K7M2Q9XH4P/offer')
    expect(posts(requests)[0]!.body).toEqual({
      lines: [
        { rfq_item_id: 71, unit_price_halalas: 43217 },
        { rfq_item_id: 72, unit_price_halalas: 15000 },
      ],
    })
    expect(document.body.textContent).toContain('تم ارسال العرض للعميل')
  })

  it('starts from the offer already sent, a piece at a time', async () => {
    const { wrapper } = await mountView(QuoteOfferView, path, () => ({ data: quoted() }))

    expect((offerInput(wrapper).element as HTMLInputElement).value).toBe('432.17')
    expect(wrapper.get('output').text()).toContain('1,296.51')
  })

  it('sends nothing until every part has its price, and says which one lacks it', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, () => ({
      data: detail({ items: [lamp, pads], items_count: 2 }),
    }))

    await priceInputs(wrapper)[0]!.setValue('500')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(posts(requests)).toEqual([])
    expect(wrapper.find('#quote-price-error-71').exists()).toBe(false)
    expect(wrapper.get('#quote-price-error-72').text()).toBe('ادخل سعر القطعة')
  })

  it('shows a refusal under the price and reads the request again', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? {
            status: 422,
            message: 'انتهت مهلة الرد على هذا الطلب.',
            data: { code: 'rfq_quoting_closed' },
          }
        : { data: detail() },
    )

    await offerInput(wrapper).setValue('300')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#quote-offer-error').text()).toBe('انتهت مهلة الرد على هذا الطلب.')
    expect(requests.filter((request) => request.method === 'GET')).toHaveLength(2)
    expect(document.body.textContent).not.toContain('تم ارسال العرض للعميل')
  })

  it("shows a part's price refusal under that part", async () => {
    const { wrapper } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? {
            status: 422,
            message: 'السعر أكبر من المسموح.',
            data: [{ 'lines.0.unit_price_halalas': ['السعر أكبر من المسموح.'] }],
          }
        : { data: detail() },
    )

    await offerInput(wrapper).setValue('3000000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#quote-price-error-71').text()).toBe('السعر أكبر من المسموح.')
    expect(wrapper.find('#quote-offer-error').exists()).toBe(false)
  })

  it('withdraws a standing offer on «الكمية غير متوفره لدي حاليا»', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? { data: quoted({ withdrawn: true, can_withdraw: false }) }
        : { data: quoted() },
    )

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/rfqs/K7M2Q9XH4P/withdraw',
    ])
    expect(document.body.textContent).toContain('تم سحب عرضك')
  })

  it('tells the API nothing when there is no offer to withdraw', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, () => ({
      data: detail(),
    }))

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(posts(requests)).toEqual([])
    expect(document.body.textContent).toContain('تم ابلاغ العميل بعدم توفر الكمية')
  })

  it('says the request was not found on a 404', async () => {
    const { wrapper } = await mountView(QuoteOfferView, path, () => ({
      status: 404,
      message: 'طلب عرض السعر غير موجود.',
    }))

    expect(wrapper.text()).toContain('طلب عرض السعر غير موجود')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
