import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { saveLinkAccess } from '@/services/api/supplier/links'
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
  sessionStorage.clear()
  document.body.innerHTML = ''
})

async function mountView(
  component: typeof QuotesView | typeof QuoteOfferView,
  path: string,
  handler: (request: RecordedRequest) => FakeReply,
  props: { linkToken?: string } = {},
) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/quotes', name: 'dashboard-quotes', component: Page },
      { path: '/dashboard/quotes/:id/offer', name: 'dashboard-quote-offer', component: Page },
      { path: '/rfq/:token', name: 'supplier-rfq-link', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(component, {
    props,
    attachTo: document.body,
    global: { plugins: [router, i18n, createPinia()] },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

/** A catalog part: its attributes as the API sends them (spec 025 §9). */
const lamp: SupplierRfqItem = {
  rfq_item_id: 71,
  part_number: '81110-06A40',
  part_name: 'فانوس كامري',
  quantity: 3,
  type: 'original',
  type_label: 'أصلي',
  brand: 'تويوتا',
  brand_logo: null,
  origin: 'اليابان',
}
/** A part that is not in the catalog: no attributes. */
const pads: SupplierRfqItem = {
  rfq_item_id: 72,
  part_number: '04465-06080',
  part_name: 'فحمات أمامية',
  quantity: 1,
  type: null,
  type_label: null,
  brand: null,
  brand_logo: null,
  origin: null,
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
    created_at: '2026-11-21T09:00:00.000000Z',
    offered_total: null,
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
    offered_total: '1296.51',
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
  /** The figures of the three tiles: sent, accepted, not accepted. */
  function tileValues(wrapper: VueWrapper): string[] {
    const figures = wrapper.get('section').findAll('.text-h2')
    return figures.map((figure) => figure.text())
  }

  it('lists the requests with their date and offered price, and the tiles from the API', async () => {
    const { wrapper, requests } = await mountView(QuotesView, '/dashboard/quotes', (request) =>
      request.path === 'supplier/rfqs/stats'
        ? { data: { sent: 12, accepted: 4, rejected: 5 } }
        : page([
            entry(),
            entry({
              reference: 'ABCDEFGH23',
              status: 'closed',
              created_at: '2026-11-18T09:00:00.000000Z',
              offered_total: '1200.00',
            }),
          ]),
    )

    // The tiles' counts from their own endpoint, and no count read from the list.
    expect(requests.map((request) => request.path).sort()).toEqual([
      'supplier/rfqs/stats',
      'supplier/rfqs?page=1',
    ])
    expect(tileValues(wrapper)).toEqual(['12', '4', '5'])
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('#K7M2Q9XH4P')
    expect(rows[0]!.text()).toContain('21/11/2026')
    expect(rows[0]!.text()).toContain('—')
    expect(rows[1]!.text()).toContain('مغلق')
    expect(rows[1]!.text()).toContain('18/11/2026')
    expect(rows[1]!.text()).toContain('1200.00')
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('keeps the tiles at a dash when their counts fail', async () => {
    const { wrapper } = await mountView(QuotesView, '/dashboard/quotes', (request) =>
      request.path === 'supplier/rfqs/stats'
        ? { status: 500, message: 'خطأ في الخادم' }
        : page([entry()]),
    )

    expect(tileValues(wrapper)).toEqual(['—', '—', '—'])
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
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
    // The catalog part's type and origin; nothing for the part outside the catalog.
    const cards = [...drawer.querySelectorAll('article')]
    expect(cards[0]!.textContent).toContain('أصلي')
    expect(cards[0]!.textContent).toContain('اليابان')
    expect(cards[1]!.querySelectorAll('.rounded-full')).toHaveLength(0)
    expect(drawer.querySelector('a')?.getAttribute('href')).toBe(
      '/dashboard/quotes/K7M2Q9XH4P/offer',
    )
  })

  it('shows the offered price from the list, in the row and the drawer', async () => {
    const { wrapper } = await mountView(QuotesView, '/dashboard/quotes', (request) =>
      request.path === 'supplier/rfqs/K7M2Q9XH4P'
        ? { data: quoted({ status: 'won', can_quote: false, can_withdraw: false }) }
        : page([entry({ status: 'won', offered_total: '1296.51' })]),
    )
    expect(wrapper.get('tbody tr').text()).toContain('21/11/2026')
    expect(wrapper.get('tbody tr').text()).toContain('1296.51')

    await wrapper.get('tbody button').trigger('click')
    await flushPromises()

    const drawer = document.body.querySelector('[role="dialog"]')!
    expect(drawer.textContent).toContain('تفاصيل العرض')
    expect(drawer.textContent).toContain('تم قبول عرضك')
    expect(drawer.textContent).toContain('1296.51')
    expect(drawer.querySelector('a')).toBeNull()
  })

  it('withdraws, after a confirmation, an offer that can no longer be priced', async () => {
    const late = { can_quote: false, can_withdraw: true }
    const { wrapper, requests } = await mountView(QuotesView, '/dashboard/quotes', (request) => {
      if (request.method === 'POST') {
        return {
          data: quoted({ ...late, withdrawn: true, can_withdraw: false, offered_total: null }),
        }
      }
      return request.path === 'supplier/rfqs/K7M2Q9XH4P'
        ? { data: quoted(late) }
        : page([entry({ status: 'replied', offered_total: '1296.51', ...late })])
    })

    await wrapper.get('tbody button').trigger('click')
    await flushPromises()

    const drawer = document.body.querySelector('[role="dialog"]')!
    // Each part's price of one piece, and the offer's net after the commission.
    expect(drawer.textContent).toContain('سعر القطعة:')
    expect(drawer.textContent).toContain('432.17')
    expect(drawer.textContent).toContain('1231.68')
    expect(drawer.textContent).not.toContain('تعديل العرض')
    expect(drawer.querySelector('a')).toBeNull()

    const withdraw = [...drawer.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'سحب العرض',
    )!
    withdraw.click()
    await flushPromises()
    expect(posts(requests)).toEqual([])
    expect(document.body.textContent).toContain('هل تريد سحب العرض؟')

    const confirm = [
      ...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ].filter((button) => button.textContent?.trim() === 'سحب العرض')
    confirm.at(-1)!.click()
    await flushPromises()

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/rfqs/K7M2Q9XH4P/withdraw',
    ])
    expect(wrapper.get('tbody tr').text()).toContain('بانتظار عرضك')
  })

  it('sends the chosen order to the API from the first page, and keeps it on the next', async () => {
    const { wrapper, requests } = await mountView(QuotesView, '/dashboard/quotes', (request) => {
      if (request.path === 'supplier/rfqs/stats') {
        return { data: { sent: 0, accepted: 0, rejected: 0 } }
      }
      if (request.path === 'supplier/rfqs?sort=highest&page=1') {
        // The API's order is shown as it is: no sorting here.
        return page(
          [
            entry({ reference: 'CHEAPER234', offered_total: '90.00' }),
            entry({ reference: 'DEARER2345', offered_total: '900.00' }),
          ],
          1,
          3,
          41,
        )
      }
      return page([entry()], 1, 3, 41)
    })
    const list = () =>
      requests.map((request) => request.path).filter((path) => !path.endsWith('/stats'))

    // On another page, a new order starts again from the first.
    await wrapper.get('nav').findAll('button')[2]!.trigger('click')
    await flushPromises()
    expect(list().at(-1)).toBe('supplier/rfqs?page=2')

    const choose = async (label: string) => {
      await wrapper.findAll('[aria-haspopup="menu"]')[0]!.trigger('click')
      const option = [...document.body.querySelectorAll('[role="menuitem"]')].find((item) =>
        item.textContent?.includes(label),
      ) as HTMLElement
      option.click()
      await flushPromises()
    }
    await choose('الاعلى سعرا')

    expect(list().at(-1)).toBe('supplier/rfqs?sort=highest&page=1')
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('CHEAPER234')
    expect(rows[1]!.text()).toContain('DEARER2345')

    await wrapper.get('nav').findAll('button')[2]!.trigger('click')
    await flushPromises()
    expect(list().at(-1)).toBe('supplier/rfqs?sort=highest&page=2')

    await choose('الاقل سعرا')
    expect(list().at(-1)).toBe('supplier/rfqs?sort=lowest&page=1')
    await choose('الاقدم')
    expect(list().at(-1)).toBe('supplier/rfqs?sort=oldest&page=1')
    await choose('الاحدث')
    expect(list().at(-1)).toBe('supplier/rfqs?sort=newest&page=1')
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

  it('declines on «الكمية غير متوفره لدي حاليا», withdrawing a standing offer with it', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? {
            data: quoted({
              status: 'declined',
              status_label: 'اعتذرت',
              offered_total: null,
              can_quote: false,
              can_withdraw: false,
            }),
          }
        : { data: quoted() },
    )
    expect((offerInput(wrapper).element as HTMLInputElement).value).not.toBe('')

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/rfqs/K7M2Q9XH4P/decline',
    ])
    expect(document.body.textContent).toContain('تم ابلاغ العميل بعدم توفر الكمية')
    // Declined: read-only, saying why, with nothing left to press.
    expect(offerInput(wrapper).attributes('readonly')).toBeDefined()
    // The offer went with the decline: its prices and total are no longer shown.
    expect((offerInput(wrapper).element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('#quote-total-title').exists()).toBe(false)
    expect(wrapper.text()).toContain('اعتذرت عن هذا الطلب')
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('الكمية غير متوفره لدي حاليا')
  })

  it('declines a request with no offer too, and shows a late refusal', async () => {
    let declines = 0
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) => {
      if (request.method === 'POST') {
        declines += 1
        return {
          status: 422,
          message: 'انتهى وقت تقديم العروض على هذا الطلب.',
          data: { code: 'rfq_quoting_closed' },
        }
      }
      return { data: declines ? detail({ can_quote: false }) : detail() }
    })

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/rfqs/K7M2Q9XH4P/decline',
    ])
    expect(wrapper.get('[role="alert"]').text()).toBe('انتهى وقت تقديم العروض على هذا الطلب.')
    // Read again: past the deadline with no offer, nothing can be done.
    expect(wrapper.text()).toContain('انتهت مهلة التسعير، فلا يمكن تعديل الأسعار.')
    expect(wrapper.text()).not.toContain('الكمية غير متوفره لدي حاليا')
  })

  it('shows the prices read-only past the deadline, and withdraws the offer once confirmed', async () => {
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) =>
      request.method === 'POST'
        ? { data: quoted({ withdrawn: true, can_quote: false, can_withdraw: false }) }
        : { data: quoted({ can_quote: false }) },
    )

    expect(offerInput(wrapper).attributes('readonly')).toBeDefined()
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('انتهت مهلة التسعير')
    expect(wrapper.text()).not.toContain('الكمية غير متوفره لدي حاليا')

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()
    expect(posts(requests)).toEqual([])
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1)!
    expect(dialog.textContent).toContain('هل تريد سحب العرض؟')
    ;[...dialog.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'نعم')!
      .click()
    await flushPromises()

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/rfqs/K7M2Q9XH4P/withdraw',
    ])
    expect(document.body.textContent).toContain('تم سحب عرضك')
    expect((offerInput(wrapper).element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('#quote-total-title').exists()).toBe(false)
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

describe('the request on the pricing page', () => {
  const path = '/dashboard/quotes/K7M2Q9XH4P/offer'
  /** The line under each part's name: its number, then its type and origin. */
  const details = (wrapper: VueWrapper) =>
    wrapper.findAll('form li .text-muted').map((line) => line.text())
  const requestDate = (wrapper: VueWrapper) => wrapper.get('form p').text()

  it('shows the request date and each part with its type and origin from the API', async () => {
    const { wrapper } = await mountView(QuoteOfferView, path, () => ({
      data: detail({ items: [lamp, pads], items_count: 2 }),
    }))

    expect(requestDate(wrapper)).toContain('تاريخ الطلب')
    expect(requestDate(wrapper)).toContain('21/11/2026')
    // A part that is not in the catalog has its number only.
    expect(details(wrapper)).toEqual(['81110-06A40 · أصلي · اليابان', '04465-06080'])
  })

  it("names the type in the API's words, and in ours when it sends none", async () => {
    const { wrapper } = await mountView(QuoteOfferView, path, () => ({
      data: detail({
        items: [
          { ...lamp, type_label: 'أصلي وكالة' },
          { ...pads, type: 'aftermarket', origin: 'الصين' },
        ],
        items_count: 2,
      }),
    }))

    expect(details(wrapper)).toEqual([
      '81110-06A40 · أصلي وكالة · اليابان',
      '04465-06080 · تجاري · الصين',
    ])
  })

  it('reads the request again in a new language, keeping the prices typed', async () => {
    const english: SupplierRfqItem = {
      ...lamp,
      part_name: 'Camry headlight',
      type_label: 'Original',
      origin: 'Japan',
    }
    const { wrapper, requests } = await mountView(QuoteOfferView, path, (request) => ({
      data: detail({
        items: [request.headers.get('Accept-Language') === 'en' ? english : lamp, pads],
        items_count: 2,
      }),
    }))
    await priceInputs(wrapper)[0]!.setValue('432.17')

    i18n.global.locale.value = 'en'
    await flushPromises()
    try {
      expect(requests.map((request) => request.headers.get('Accept-Language'))).toEqual([
        'ar',
        'en',
      ])
      expect(wrapper.text()).toContain('Camry headlight')
      expect(details(wrapper)).toEqual(['81110-06A40 · Original · Japan', '04465-06080'])
      expect((offerInput(wrapper).element as HTMLInputElement).value).toBe('432.17')
    } finally {
      i18n.global.locale.value = 'ar'
      await flushPromises()
    }
  })

  it('reads the same request from the WhatsApp link, priced a piece at a time', async () => {
    const token = 'b'.repeat(64)
    saveLinkAccess(
      { kind: 'rfq', token },
      { access_token: 'access-1', expires_at: '2099-01-01T00:00:00.000000Z' },
    )
    const { wrapper, requests } = await mountView(
      QuoteOfferView,
      `/rfq/${token}`,
      () => ({ data: quoted({ items: [lamp, pads], items_count: 2 }) }),
      { linkToken: token },
    )

    expect(requests.map((request) => [request.path, request.headers.get('X-Rfq-Token')])).toEqual([
      [`rfq-links/${token}`, 'access-1'],
    ])
    expect(requestDate(wrapper)).toContain('21/11/2026')
    expect(details(wrapper)).toEqual(['81110-06A40 · أصلي · اليابان', '04465-06080'])
    expect(priceInputs(wrapper)).toHaveLength(2)
    expect((offerInput(wrapper).element as HTMLInputElement).value).toBe('432.17')
  })

  it('declines from the WhatsApp link with its token', async () => {
    const token = 'c'.repeat(64)
    saveLinkAccess(
      { kind: 'rfq', token },
      { access_token: 'access-2', expires_at: '2099-01-01T00:00:00.000000Z' },
    )
    const { wrapper, requests } = await mountView(
      QuoteOfferView,
      `/rfq/${token}`,
      (request) =>
        request.method === 'POST'
          ? { data: detail({ status: 'declined', status_label: 'اعتذرت', can_quote: false }) }
          : { data: detail() },
      { linkToken: token },
    )

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(
      posts(requests).map((request) => [
        request.path,
        request.headers.get('X-Rfq-Token'),
        request.headers.get('Authorization'),
      ]),
    ).toEqual([[`rfq-links/${token}/decline`, 'access-2', null]])
    expect(document.body.textContent).toContain('تم ابلاغ العميل بعدم توفر الكمية')
    expect(wrapper.text()).toContain('اعتذرت عن هذا الطلب')
  })
})
