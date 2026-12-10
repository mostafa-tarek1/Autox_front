import { createHead } from '@unhead/vue/client'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, type Component } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import AddOfferDrawer from '@/components/dashboard/products/AddOfferDrawer.vue'
import AddProductsCard from '@/components/dashboard/products/AddProductsCard.vue'
import AlternativesDrawer from '@/components/dashboard/products/AlternativesDrawer.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import { i18n } from '@/plugins/i18n'
import {
  toSupplierProduct,
  type CatalogImport,
  type CatalogPart,
  type OfferAlternative,
  type SupplierOffer,
  type SupplierPart,
} from '@/services/api/supplier/products'
import CatalogView from '@/views/dashboard/products/CatalogView.vue'
import ProductNewView from '@/views/dashboard/products/ProductNewView.vue'
import ProductsView from '@/views/dashboard/products/ProductsView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  // A language switch is undone once nothing watches it, even when its test failed midway.
  i18n.global.locale.value = 'ar'
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard/products', name: 'dashboard-products', component: Page },
      { path: '/dashboard/products/catalog', name: 'dashboard-catalog', component: Page },
      { path: '/dashboard/products/new', name: 'dashboard-product-new', component: Page },
      {
        path: '/dashboard/products/excel-review',
        name: 'dashboard-excel-review',
        component: Page,
      },
    ],
  })
}

async function mountView(
  component: Component,
  path: string,
  handler: (request: RecordedRequest) => FakeReply | Promise<FakeReply>,
) {
  const server = useFakeApi(handler, SUPPLIER)
  const router = makeRouter()
  await router.replace(path)
  const wrapper = mount(component, {
    global: { plugins: [router, i18n, createPinia(), createHead()], stubs: { teleport: true } },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

function part(id: number, overrides: Partial<SupplierPart> = {}): SupplierPart {
  return {
    id,
    number: `81110-06A${id}`,
    name: 'شمعة أمامية يسار',
    type: 'original',
    type_label: 'أصلي',
    brand: 'تويوتا',
    origin: 'اليابان',
    status: 'active',
    status_label: 'نشطة',
    ...overrides,
  }
}

function catalogPart(id: number, myOfferId: number | null = null): CatalogPart {
  return { ...part(id), my_offer_id: myOfferId }
}

function offer(id: number, overrides: Partial<SupplierOffer> = {}): SupplierOffer {
  return {
    id,
    part: part(id + 10),
    price: '1000.00',
    commission: '50.00',
    net: '950.00',
    trader_price: { before_vat: '1000.00', vat: '150.00', total: '1150.00' },
    quantity: 3,
    reserved_quantity: 0,
    is_active: true,
    discount: null,
    alternatives_count: 0,
    shown_to_traders: true,
    updated_at: '2026-12-08T10:00:00.000000Z',
    ...overrides,
  }
}

const page = (total: number, lastPage = 1) => ({ current_page: 1, last_page: lastPage, total })

function buttonWith(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) {
    throw new Error(`No button «${text}»`)
  }
  return button
}

describe('«قطع الغيار»', () => {
  function offersHandler(extra: (request: RecordedRequest) => FakeReply | null = () => null) {
    return (request: RecordedRequest): FakeReply => {
      const answer = extra(request)
      if (answer) {
        return answer
      }
      if (request.method === 'GET' && request.path.startsWith('supplier/offers?')) {
        return { data: { offers: [offer(1), offer(2, { price: '80.00' })], meta: page(2, 3) } }
      }
      return { status: 404 }
    }
  }

  it("lists the supplier's offers with its own token, and searches through the API", async () => {
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler(),
    )

    expect(requests.map((request) => [request.path, request.headers.get('Authorization')])).toEqual(
      [['supplier/offers?page=1', 'Bearer supplier-token']],
    )
    const list = wrapper.get('ul').text()
    expect(list).toContain('81110-06A11')
    expect(list).toContain('شمعة أمامية يسار')
    expect(list).toContain('أصلي')
    expect(list).toContain('1,000.00')
    expect(wrapper.find('nav').exists()).toBe(true)

    vi.useFakeTimers()
    await wrapper.get('input[type="search"]').setValue(' 06a1 ')
    vi.advanceTimersByTime(300)
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('supplier/offers?search=06a1&page=1')
  })

  it('asks the API for each order from page 1, and shows the rows in its order', async () => {
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.url.searchParams.get('sort') === 'lowest'
          ? { data: { offers: [offer(2, { price: '80.00' }), offer(1)], meta: page(2, 3) } }
          : null,
      ),
    )
    await buttonWith(wrapper, '2').trigger('click')
    await flushPromises()

    const select = wrapper.get('select')
    expect(
      [...(select.element as HTMLSelectElement).options].map((option) => option.value),
    ).toEqual(['', 'newest', 'priceAsc', 'priceDesc'])
    for (const sort of ['priceAsc', 'priceDesc', 'newest', '']) {
      await select.setValue(sort)
      await flushPromises()
    }

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/offers?page=1',
      'supplier/offers?page=2',
      'supplier/offers?sort=lowest&page=1',
      'supplier/offers?sort=highest&page=1',
      'supplier/offers?sort=newest&page=1',
      'supplier/offers?page=1',
    ])
    await select.setValue('priceAsc')
    await flushPromises()
    const numbers = wrapper.findAll('li span[dir="ltr"]').map((cell) => cell.text())
    expect(numbers).toEqual(['81110-06A12', '81110-06A11'])
  })

  it('keeps the search within the 100 characters the API takes', async () => {
    const { wrapper } = await mountView(ProductsView, '/dashboard/products', offersHandler())

    expect(wrapper.get('input[type="search"]').attributes('maxlength')).toBe('100')
  })

  it("pauses an offer with the switch and shows the API's answer", async () => {
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.method === 'PATCH'
          ? { message: 'تم إيقاف العرض.', data: offer(1, { is_active: false }) }
          : null,
      ),
    )
    const toggle = wrapper.get('button[role="switch"]')
    expect(toggle.attributes('aria-checked')).toBe('true')

    await toggle.trigger('click')
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'PATCH',
      path: 'supplier/offers/1/activity',
      body: { active: false },
    })
    expect(wrapper.get('button[role="switch"]').attributes('aria-checked')).toBe('false')
  })

  it("shows the server's message when the current terms are not accepted", async () => {
    const { wrapper } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.method === 'PATCH'
          ? { status: 403, message: 'يجب الموافقة على الشروط الحالية.', data: { terms_version: 3 } }
          : null,
      ),
    )

    await wrapper.get('button[role="switch"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('يجب الموافقة على الشروط الحالية.')
    expect(wrapper.get('button[role="switch"]').attributes('aria-checked')).toBe('true')
  })

  it('deletes an offer once confirmed, then reads the page again', async () => {
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.method === 'DELETE' ? { message: 'تم حذف العرض.', data: [] } : null,
      ),
    )

    await wrapper.get('button[aria-label="حذف القطعة 81110-06A11"]').trigger('click')
    await buttonWith(wrapper, 'نعم').trigger('click')
    await flushPromises()

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'GET supplier/offers?page=1',
      'DELETE supplier/offers/1',
      'GET supplier/offers?page=1',
    ])
  })

  it('marks an offer whose part is in review, with no switch or discount for it', async () => {
    const inReview = part(11, { status: 'pending', status_label: 'قيد المراجعة' })
    const { wrapper } = await mountView(ProductsView, '/dashboard/products', (request) =>
      request.path.startsWith('supplier/offers?')
        ? { data: { offers: [offer(1, { part: inReview }), offer(2)], meta: page(2) } }
        : { status: 404 },
    )

    const [pending, live] = wrapper.findAll('ul[aria-label="قطع الغيار"] > li')
    expect(pending!.text()).toContain('قيد المراجعة')
    expect(pending!.find('button[role="switch"]').exists()).toBe(false)
    expect(pending!.find('button[aria-label="اضافة عرض على القطعة 81110-06A11"]').exists()).toBe(
      false,
    )
    expect(pending!.find('button[aria-label="ادارة البدائل للقطعة 81110-06A11"]').exists()).toBe(
      true,
    )
    expect(pending!.find('button[aria-label="تعديل القطعة 81110-06A11"]').exists()).toBe(true)
    expect(pending!.find('button[aria-label="حذف القطعة 81110-06A11"]').exists()).toBe(true)
    expect(live!.text()).not.toContain('قيد المراجعة')
    expect(live!.find('button[role="switch"]').exists()).toBe(true)
    expect(live!.find('button[aria-label="اضافة عرض على القطعة 81110-06A12"]').exists()).toBe(true)
  })

  it("opens an offer's alternatives again on return, each with its own price and quantity", async () => {
    const alternatives: OfferAlternative[] = [
      { ...part(19), my_offer: { id: 77, price: '80.50', quantity: 4, is_active: false } },
      {
        ...part(20, { status: 'pending', status_label: 'قيد المراجعة' }),
        my_offer: { id: 78, price: '120.00', quantity: null, is_active: true },
      },
      { ...part(21), my_offer: null },
    ]
    const { wrapper, requests, router } = await mountView(
      ProductsView,
      '/dashboard/products?alternatives=7',
      offersHandler((request) => {
        if (request.path === 'supplier/offers/7') {
          return { data: offer(7) }
        }
        if (request.path === 'supplier/offers/7/alternatives') {
          return { data: { alternatives } }
        }
        return request.method === 'DELETE'
          ? {
              message: 'تمت إزالة البديل، وعرضك على هذه القطعة باقٍ كما هو.',
              data: { alternatives: alternatives.slice(1) },
            }
          : null
      }),
    )
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products')
    const drawer = wrapper.getComponent(AlternativesDrawer)
    expect(drawer.props('open')).toBe(true)
    const [main, paused, pending, unpriced] = drawer.findAll('article')
    expect(main!.text()).toContain('81110-06A17')
    expect(paused!.text()).toContain('80.50')
    expect(paused!.text()).toContain('4')
    expect(paused!.text()).toContain('غير متوفر')
    expect(pending!.text()).toContain('قيد المراجعة')
    expect(pending!.text()).toContain('120.00')
    expect(pending!.text()).toContain('غير محددة')
    expect(pending!.text()).not.toContain('غير متوفر')
    expect(unpriced!.text()).toContain('ليس لديك عرض على هذه القطعة')

    await drawer.get('button[aria-label="ازالة البديل 81110-06A19"]').trigger('click')
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'DELETE',
      path: 'supplier/offers/7/alternatives/19',
    })
    expect(drawer.findAll('article')).toHaveLength(3)
    expect(drawer.get('[role="status"]').text()).toBe(
      'تمت إزالة البديل، وعرضك على هذه القطعة باقٍ كما هو.',
    )
  })

  it('reads the page and the part the panel shows again in the new language', async () => {
    /** The offer with its part's name and country in the request's language. */
    const named = (id: number, request: RecordedRequest) =>
      request.headers.get('Accept-Language') === 'en'
        ? offer(id, { part: part(id + 10, { name: 'Front left spark plug', origin: 'Japan' }) })
        : offer(id)
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products?alternatives=7',
      (request) => {
        if (request.path.startsWith('supplier/offers?')) {
          return { data: { offers: [named(1, request), named(2, request)], meta: page(2, 3) } }
        }
        if (request.path === 'supplier/offers/7') {
          return { data: named(7, request) }
        }
        return request.path === 'supplier/offers/7/alternatives'
          ? { data: { alternatives: [] } }
          : { status: 404 }
      },
    )
    await buttonWith(wrapper, '2').trigger('click')
    await flushPromises()

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect(
      requests
        .filter((request) => !request.path.endsWith('/alternatives'))
        .map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      ['supplier/offers?page=1', 'ar'],
      ['supplier/offers/7', 'ar'],
      ['supplier/offers?page=2', 'ar'],
      // The same page, and the part in the panel.
      ['supplier/offers?page=2', 'en'],
      ['supplier/offers/7', 'en'],
    ])
    expect(wrapper.get('ul').text()).toContain('Front left spark plug')
    expect(wrapper.get('ul').text()).not.toContain('شمعة أمامية يسار')
    const drawer = wrapper.getComponent(AlternativesDrawer)
    expect(drawer.props('open')).toBe(true)
    expect(drawer.get('article').text()).toContain('Front left spark plug')
    expect(drawer.get('article').text()).toContain('Japan')
  })

  it('uploads the Excel file, then follows it on the review page', async () => {
    const job: CatalogImport = {
      id: 7,
      kind: 'supplier_offers',
      original_name: 'stock.xlsx',
      status: 'queued',
      status_label: 'في الانتظار',
      summary: null,
      confirmed_at: null,
      expires_at: null,
      started_at: null,
      finished_at: null,
      created_at: '2026-12-09T08:00:00.000000Z',
    }
    const { wrapper, requests, router } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.path === 'supplier/offers/imports'
          ? { status: 202, message: 'تم استلام الملف.', data: job }
          : null,
      ),
    )

    await buttonWith(wrapper, 'اضافة Excel').trigger('click')
    const file = new File(['number,price'], 'stock.xlsx')
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const upload = requests.at(-1)!
    expect([upload.method, upload.path]).toEqual(['POST', 'supplier/offers/imports'])
    expect((upload.body as FormData).get('file')).toBeInstanceOf(File)
    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products/excel-review?import=7')
  })

  it("keeps the upload modal open with the API's reason when the file is refused", async () => {
    const { wrapper } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler((request) =>
        request.path === 'supplier/offers/imports'
          ? {
              status: 422,
              message: 'تحقق من البيانات.',
              data: [{ file: ['يجب أن يكون الملف من نوع xlsx أو csv.'] }],
            }
          : null,
      ),
    )

    await buttonWith(wrapper, 'اضافة Excel').trigger('click')
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'stock.csv')] })
    await input.trigger('change')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('يجب أن يكون الملف من نوع xlsx أو csv.')
    expect(wrapper.find('input[type="file"]').exists()).toBe(true)
  })
})

describe('«اضافة قطع غيار» card', () => {
  it("downloads the API's template with the supplier's token", async () => {
    const createObjectURL = vi.fn<() => string>(() => 'blob:template')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<() => void>() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { wrapper, requests } = await mountView(AddProductsCard, '/dashboard/products', () => ({
      data: [],
    }))

    await buttonWith(wrapper, 'تحميل قالب ملف Excel لرفع المنتجات عليه').trigger('click')
    await flushPromises()

    expect(requests.map((request) => [request.path, request.headers.get('Authorization')])).toEqual(
      [['supplier/offers/template', 'Bearer supplier-token']],
    )
    expect(createObjectURL).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
  })
})

describe('«اضافة عرض علي القطعة»', () => {
  async function openDrawer(
    source: SupplierOffer,
    handler: (request: RecordedRequest) => FakeReply,
  ) {
    const server = useFakeApi(handler, SUPPLIER)
    const wrapper = mount(AddOfferDrawer, {
      props: { product: toSupplierProduct(source), open: false },
      global: { plugins: [i18n], stubs: { teleport: true } },
    })
    mounted.push(wrapper)
    await wrapper.setProps({ open: true })
    await nextTick()
    return { ...server, wrapper }
  }

  it('applies the discount with its price and Riyadh days', async () => {
    const answer = offer(1, {
      discount: {
        price: '850.00',
        starts_on: '2026-12-10',
        ends_on: '2026-12-20',
        status: 'scheduled',
        status_label: 'مجدول',
        stopped_by_admin: false,
        stop_reason: null,
      },
    })
    const { wrapper, requests } = await openDrawer(offer(1), () => ({
      message: 'تم تطبيق الخصم.',
      data: answer,
    }))

    await wrapper.get('input[inputmode="decimal"]').setValue('850')
    const [startsOn, endsOn] = wrapper.findAll('input[type="date"]')
    await startsOn!.setValue('2026-12-10')
    await endsOn!.setValue('2026-12-20')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({
      method: 'PUT',
      path: 'supplier/offers/1/discount',
      body: { price: '850', starts_on: '2026-12-10', ends_on: '2026-12-20' },
    })
    expect(wrapper.emitted('saved')).toEqual([[answer, 'apply']])
  })

  it("puts the API's refusal under the field it is about", async () => {
    const { wrapper } = await openDrawer(offer(1), () => ({
      status: 422,
      message: 'تحقق من البيانات.',
      data: [{ starts_on: ['لا يمكن أن يبدأ الخصم في يوم مضى.'] }],
    }))

    await wrapper.get('input[inputmode="decimal"]').setValue('850')
    const [startsOn, endsOn] = wrapper.findAll('input[type="date"]')
    await startsOn!.setValue('2026-12-01')
    await endsOn!.setValue('2026-12-20')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('لا يمكن أن يبدأ الخصم في يوم مضى.')
    expect(wrapper.emitted('saved')).toBeUndefined()
    expect(wrapper.props('open')).toBe(true)
  })

  it('shows a scheduled discount with its API label, and stops it', async () => {
    const scheduled = offer(1, {
      discount: {
        price: '850.00',
        starts_on: '2026-12-10',
        ends_on: '2026-12-20',
        status: 'scheduled',
        status_label: 'مجدول',
        stopped_by_admin: false,
        stop_reason: null,
      },
    })
    const stopped = offer(1, {
      discount: { ...scheduled.discount!, status: 'stopped', status_label: 'متوقف' },
    })
    const { wrapper, requests } = await openDrawer(scheduled, () => ({ data: stopped }))

    expect(wrapper.text()).toContain('مجدول')
    expect(wrapper.text()).toContain('10/12/2026 - 20/12/2026')
    expect((wrapper.get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe(
      '850.00',
    )

    await buttonWith(wrapper, 'ايقاف الخصم').trigger('click')
    await flushPromises()

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST supplier/offers/1/discount/stop',
    ])
    expect(wrapper.emitted('saved')).toEqual([[stopped, 'stop']])
  })
})

describe('«اضافة قطع غيار» from the catalogue', () => {
  const parts = [catalogPart(1), catalogPart(2), catalogPart(3, 33)]

  function catalogHandler(
    extra: (request: RecordedRequest) => FakeReply | null,
    list: CatalogPart[] = parts,
  ) {
    return (request: RecordedRequest): FakeReply => {
      if (request.path.startsWith('supplier/catalog/parts')) {
        return { data: { parts: list, meta: page(list.length) } }
      }
      return extra(request) ?? { status: 404 }
    }
  }

  /** Picks the cards at `indexes` and types a price for each, in the order the inputs show. */
  async function pick(wrapper: VueWrapper, indexes: number[], prices: string[]) {
    const boxes = wrapper.findAll('input[type="checkbox"]')
    for (const index of indexes) {
      await boxes[index]!.setValue(true)
    }
    const inputs = wrapper.findAll('input[inputmode="decimal"]')
    for (const [index, price] of prices.entries()) {
      await inputs[index]!.setValue(price)
    }
  }

  it('adds the picked parts in one request, and keeps the refused ones picked with why', async () => {
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog',
      catalogHandler(
        (request) =>
          request.path === 'supplier/offers/bulk'
            ? {
                message: 'أُضيف عرض واحد.',
                data: {
                  created: [offer(41, { part: part(1) })],
                  rejected: [
                    {
                      part_id: 2,
                      code: 'part_unavailable',
                      reason: 'لا يمكن إضافة عرض على هذه القطعة.',
                    },
                    {
                      part_id: 4,
                      code: 'already_offered',
                      reason: 'لديك عرض على هذه القطعة بالفعل؛ عدّله بدل إضافته.',
                      offer_id: 77,
                    },
                  ],
                },
              }
            : null,
        [...parts, catalogPart(4)],
      ),
    )

    const boxes = wrapper.findAll('input[type="checkbox"]')
    expect(boxes[2]!.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('لديك عرض على هذه القطعة.')
    await pick(wrapper, [0, 1, 3], ['100', '95.5', '60'])
    await wrapper.findAll('input[inputmode="numeric"]')[0]!.setValue('5')
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    const posts = requests.filter((request) => request.method === 'POST')
    expect(posts.map((request) => [request.path, request.body])).toEqual([
      [
        'supplier/offers/bulk',
        {
          offers: [
            { part_id: 1, price: '100', quantity: 5 },
            { part_id: 2, price: '95.5' },
            { part_id: 4, price: '60' },
          ],
        },
      ],
    ])
    expect(wrapper.get('[role="alert"]').text()).toBe(
      '81110-06A2: لا يمكن إضافة عرض على هذه القطعة. · 81110-06A4: لديك عرض على هذه القطعة بالفعل؛ عدّله بدل إضافته.',
    )
    expect(wrapper.get('[role="status"]').text()).toBe('أُضيف عرض واحد.')
    // The refused part stays picked, its reason under its fields.
    expect(wrapper.text()).toContain('تم تحديد 1 قطع')
    const cards = wrapper.findAll('li')
    expect(cards[1]!.text()).toContain('لا يمكن إضافة عرض على هذه القطعة.')
    // The added part, and the one offered already, are locked and link to the offer to edit.
    const after = wrapper.findAll('input[type="checkbox"]')
    expect(after[0]!.attributes('disabled')).toBeDefined()
    expect(after[3]!.attributes('disabled')).toBeDefined()
    expect(cards[0]!.get('a').attributes('href')).toBe('/dashboard/products/new?id=41')
    expect(cards[3]!.get('a').attributes('href')).toBe('/dashboard/products/new?id=77')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })

  it('puts a line the API refuses on its part, as the whole request is refused', async () => {
    const { wrapper } = await mountView(
      CatalogView,
      '/dashboard/products/catalog',
      catalogHandler((request) =>
        request.path === 'supplier/offers/bulk'
          ? {
              status: 422,
              message: 'تحقق من البيانات.',
              data: [{ 'offers.1.quantity': ['الكمية كبيرة جدًا.'] }],
            }
          : null,
      ),
    )

    await pick(wrapper, [0, 1], ['100', '95'])
    await wrapper.findAll('input[inputmode="numeric"]')[1]!.setValue('999999')
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('81110-06A2: الكمية كبيرة جدًا.')
    expect(wrapper.text()).toContain('تم تحديد 2 قطع')
    expect(wrapper.findAll('li')[1]!.text()).toContain('الكمية كبيرة جدًا.')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })

  it('says so and goes back to the list once every picked part is added', async () => {
    const { wrapper, router } = await mountView(
      CatalogView,
      '/dashboard/products/catalog',
      catalogHandler((request) =>
        request.path === 'supplier/offers/bulk'
          ? { data: { created: [offer(41, { part: part(1) })], rejected: [] } }
          : null,
      ),
    )

    await pick(wrapper, [0], ['100'])
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('message')).toBe('تم الاضافة بنجاح')
    modal.vm.$emit('closed')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products')
  })

  it('offers «الأحدث» only, asked of the API from page 1, and searches without it', async () => {
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog',
      (request) =>
        request.path.startsWith('supplier/catalog/parts')
          ? { data: { parts, meta: page(3, 2) } }
          : { status: 404 },
    )
    await buttonWith(wrapper, '2').trigger('click')
    await flushPromises()

    const select = wrapper.get('select')
    expect([...(select.element as HTMLSelectElement).options].map((option) => option.text)).toEqual(
      ['اختر', 'الأحدث'],
    )
    await select.setValue('newest')
    await flushPromises()
    vi.useFakeTimers()
    await wrapper.get('input[type="search"]').setValue('06a4')
    vi.advanceTimersByTime(300)
    await flushPromises()
    await select.setValue('')
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/parts?page=1',
      'supplier/catalog/parts?page=2',
      'supplier/catalog/parts?sort=newest&page=1',
      'supplier/catalog/parts?search=06a4&sort=newest&page=1',
      'supplier/catalog/parts?search=06a4&page=1',
    ])
  })

  /** The offer gaining alternatives: offer 5, on part 2 (hidden from the list). */
  function alternativesHandler(extra: (request: RecordedRequest) => FakeReply | null) {
    return catalogHandler((request) =>
      request.path === 'supplier/offers/5'
        ? { data: offer(5, { part: part(2, { name: 'فانوس امامي' }) }) }
        : extra(request),
    )
  }

  it("adds the picked parts to the offer's alternatives with their prices", async () => {
    const { wrapper, requests, router } = await mountView(
      CatalogView,
      '/dashboard/products/catalog?alternativeFor=5',
      alternativesHandler((request) =>
        request.method === 'POST'
          ? { message: 'تم حفظ البدائل.', data: { alternatives: [] } }
          : null,
      ),
    )

    expect(wrapper.get('h1').text()).toBe('اضافة بدائل للقطعة فانوس امامي')
    expect(wrapper.get('h1 + p').text()).toBe('81110-06A2')
    await vi.waitFor(() => expect(document.title).toBe('اضافة بدائل | بارتس اكس'))
    // The offer's own part is not offered as its alternative.
    expect(wrapper.findAll('li').map((card) => card.get('[dir="ltr"]').text())).toEqual([
      '81110-06A1',
      '81110-06A3',
    ])
    const boxes = wrapper.findAll('input[type="checkbox"]')
    // A part the supplier offers can be an alternative: its offer gets the price typed.
    expect(boxes[1]!.attributes('disabled')).toBeUndefined()
    expect(wrapper.findAll('li')[1]!.text()).toContain('سيُعدَّل سعره')
    await pick(wrapper, [0, 1], ['70', '65.25'])
    await wrapper.findAll('input[inputmode="numeric"]')[0]!.setValue('2')
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      ['GET', 'supplier/catalog/parts?page=1', undefined],
      ['GET', 'supplier/offers/5', undefined],
      [
        'POST',
        'supplier/offers/5/alternatives',
        {
          alternatives: [
            { part_id: 1, price: '70', quantity: 2 },
            { part_id: 3, price: '65.25' },
          ],
        },
      ],
    ])
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('message')).toBe('تمت اضافة البدائل بنجاح')
    modal.vm.$emit('closed')
    await flushPromises()

    // Back on the list, with the offer's alternatives open again.
    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products?alternatives=5')
  })

  it('reads the parts and the offer again in the new language, keeping the picks and the page', async () => {
    const english = (entry: CatalogPart): CatalogPart => ({
      ...entry,
      name: 'Front left spark plug',
      origin: 'Japan',
    })
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog?alternativeFor=5',
      (request) => {
        const en = request.headers.get('Accept-Language') === 'en'
        if (request.path.startsWith('supplier/catalog/parts')) {
          return { data: { parts: en ? parts.map(english) : parts, meta: page(3, 2) } }
        }
        return request.path === 'supplier/offers/5'
          ? { data: offer(5, { part: part(2, { name: en ? 'Headlamp' : 'فانوس امامي' }) }) }
          : { status: 404 }
      },
    )
    await buttonWith(wrapper, '2').trigger('click')
    await flushPromises()
    await pick(wrapper, [0], ['70'])

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect(
      requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      ['supplier/catalog/parts?page=1', 'ar'],
      ['supplier/offers/5', 'ar'],
      ['supplier/catalog/parts?page=2', 'ar'],
      ['supplier/catalog/parts?page=2', 'en'],
      ['supplier/offers/5', 'en'],
    ])
    expect(wrapper.get('h1').text()).toContain('Headlamp')
    const card = wrapper.findAll('li')[0]!
    expect(card.text()).toContain('Front left spark plug')
    expect(card.text()).toContain('Japan')
    expect((card.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true)
    expect((card.get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe('70')
  })

  it('asks for a price for each alternative', async () => {
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog?alternativeFor=5',
      alternativesHandler(() => null),
    )

    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(true)
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('يرجى إدخال سعر لكل قطعة محددة')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
  })

  it('names the parts that cannot be alternatives, and adds none', async () => {
    const { wrapper } = await mountView(
      CatalogView,
      '/dashboard/products/catalog?alternativeFor=5',
      alternativesHandler((request) =>
        request.method === 'POST'
          ? {
              status: 422,
              message: 'لا يمكن اعتماد هذه القطع كبدائل: 3.',
              data: { part_ids: [3] },
            }
          : null,
      ),
    )

    await pick(wrapper, [0, 1], ['70', '65'])
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('لا يمكن اعتماد هذه القطع كبدائل: 3.')
    const cards = wrapper.findAll('li')
    expect(cards[0]!.text()).not.toContain('لا يمكن اعتماد هذه القطعة بديلًا')
    expect(cards[1]!.text()).toContain('لا يمكن اعتماد هذه القطعة بديلًا')
    expect(wrapper.text()).toContain('تم تحديد 2 قطع')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })
})

describe('«اضافة قطعة جديدة»', () => {
  const filters = {
    part_types: [
      { value: 'original', label: 'أصلي' },
      { value: 'aftermarket', label: 'تجاري' },
    ],
    car_brands: [
      { id: 1, name: 'تويوتا', logo: null },
      { id: 2, name: 'كيا', logo: null },
    ],
    origin_countries: [
      { id: 3, name: 'اليابان' },
      { id: 4, name: 'تايوان' },
    ],
  }
  const noParts = { data: { parts: [], meta: page(0) } }

  /** The lists and the number lookups (nothing found), then `extra` for the rest. */
  function newPartHandler(extra: (request: RecordedRequest) => FakeReply) {
    return (request: RecordedRequest): FakeReply => {
      if (request.path === 'supplier/catalog/filters') {
        return { data: filters }
      }
      if (request.path.startsWith('supplier/catalog/parts')) {
        return noParts
      }
      return extra(request)
    }
  }

  async function fill(wrapper: VueWrapper, number: string, quantity = '') {
    vi.useFakeTimers()
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue(number)
    vi.advanceTimersByTime(400)
    await flushPromises()
    await inputs[1]!.setValue('رفرف أمامي')
    const selects = wrapper.findAll('select')
    if (!(selects[1]!.element as HTMLSelectElement).disabled) {
      await selects[1]!.setValue(4)
      await selects[2]!.setValue(1)
    }
    await wrapper.get('input[inputmode="decimal"]').setValue('120')
    await wrapper.get('input[inputmode="numeric"]').setValue(quantity)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  it('adds a part the catalogue lacks, for the admin to review, with the ids picked', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      newPartHandler(() => ({
        status: 201,
        data: offer(51, { part: part(70, { number: 'NEW-1', status: 'pending' }) }),
      })),
    )

    await fill(wrapper, 'NEW-1')

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['GET', 'supplier/catalog/filters'],
      ['GET', 'supplier/catalog/parts?number=NEW-1'],
      ['POST', 'supplier/parts'],
    ])
    expect(requests[2]!.body).toEqual({
      number: 'NEW-1',
      name: 'رفرف أمامي',
      type: 'original',
      car_brand_id: 1,
      origin_country_id: 4,
      price: '120',
      quantity: null,
    })
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('tone')).toBe('review')
  })

  it('reads the lists again when they could not be read', async () => {
    let fail = true
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      (request) =>
        request.path === 'supplier/catalog/filters' && fail
          ? { status: 500, message: 'خطأ في الخادم.' }
          : newPartHandler(() => ({ status: 404 }))(request),
    )
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('تعذر تحميل قوائم النوع وبلد الصنع وماركة السيارة')
    fail = false
    await alert.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    const countries = wrapper.findAll('select')[1]!.findAll('option')
    expect(countries.map((option) => option.text())).toEqual(['اختر', 'اليابان', 'تايوان'])
    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/filters',
      'supplier/catalog/filters',
    ])
  })

  it('reads the lists again in the new language, also while they are on their way', async () => {
    const english = {
      part_types: [
        { value: 'original', label: 'Original' },
        { value: 'aftermarket', label: 'Aftermarket' },
      ],
      car_brands: [
        { id: 1, name: 'Toyota', logo: null },
        { id: 2, name: 'Kia', logo: null },
      ],
      origin_countries: [
        { id: 3, name: 'Japan' },
        { id: 4, name: 'Taiwan' },
      ],
    }
    let answerFirst = () => {}
    const firstHeld = new Promise<void>((resolve) => (answerFirst = resolve))
    let reads = 0
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      async (request) => {
        if (request.path !== 'supplier/catalog/filters') {
          return { status: 404 }
        }
        // The first read, in Arabic, answers only after the switch to English.
        if (++reads === 1) {
          await firstHeld
        }
        return { data: request.headers.get('Accept-Language') === 'en' ? english : filters }
      },
    )
    await wrapper.findAll('input')[1]!.setValue('رفرف أمامي')
    const countries = () =>
      wrapper
        .findAll('select')[1]!
        .findAll('option')
        .slice(1)
        .map((option) => option.text())

    i18n.global.locale.value = 'en'
    await flushPromises()
    answerFirst()
    await flushPromises()

    expect(countries()).toEqual(['Japan', 'Taiwan'])
    await wrapper.findAll('select')[1]!.setValue(4)

    i18n.global.locale.value = 'ar'
    await flushPromises()

    expect(
      requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      ['supplier/catalog/filters', 'ar'],
      ['supplier/catalog/filters', 'en'],
      ['supplier/catalog/filters', 'ar'],
    ])
    expect(countries()).toEqual(['اليابان', 'تايوان'])
    // What was typed and picked stays.
    expect((wrapper.findAll('select')[1]!.element as HTMLSelectElement).value).toBe('4')
    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe('رفرف أمامي')
  })

  it('reads an offer to edit again in the new language while it is on its way', async () => {
    let answerFirst = () => {}
    const firstHeld = new Promise<void>((resolve) => (answerFirst = resolve))
    let reads = 0
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?id=77',
      async (request) => {
        // The first read, in Arabic, answers only after the switch to English.
        if (++reads === 1) {
          await firstHeld
        }
        return request.headers.get('Accept-Language') === 'en'
          ? { data: offer(77, { part: part(87, { name: 'Front left spark plug' }) }) }
          : { data: offer(77) }
      },
    )

    i18n.global.locale.value = 'en'
    await flushPromises()
    answerFirst()
    await flushPromises()

    expect(
      requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      ['supplier/offers/77', 'ar'],
      ['supplier/offers/77', 'en'],
    ])
    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe(
      'Front left spark plug',
    )
  })

  it('takes the new language for an offer on screen, keeping the price typed', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?id=77',
      (request) =>
        request.headers.get('Accept-Language') === 'en'
          ? { data: offer(77, { part: part(87, { name: 'Front left spark plug' }) }) }
          : { data: offer(77) },
    )
    await wrapper.get('input[inputmode="decimal"]').setValue('120')

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/offers/77',
      'supplier/offers/77',
    ])
    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe(
      'Front left spark plug',
    )
    expect((wrapper.get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe(
      '120',
    )
  })

  it('looks the catalogue part of the typed number up again in the new language', async () => {
    const { wrapper } = await mountView(ProductNewView, '/dashboard/products/new', (request) => {
      const english = request.headers.get('Accept-Language') === 'en'
      if (request.path === 'supplier/catalog/filters') {
        return { data: filters }
      }
      return {
        data: {
          parts: [
            english ? { ...catalogPart(12), name: 'Front left spark plug' } : catalogPart(12),
          ],
          meta: page(1),
        },
      }
    })
    vi.useFakeTimers()
    await wrapper.findAll('input')[0]!.setValue('8111006a12')
    vi.advanceTimersByTime(400)
    await flushPromises()
    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe(
      'شمعة أمامية يسار',
    )

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe(
      'Front left spark plug',
    )
  })

  it('offers on the catalogue part with the typed number, without its brand or country', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      (request) => {
        if (request.path === 'supplier/catalog/filters') {
          return { data: filters }
        }
        if (request.path.startsWith('supplier/catalog/parts')) {
          return { data: { parts: [catalogPart(12)], meta: page(1) } }
        }
        return { status: 201, data: offer(52, { part: part(12) }) }
      },
    )

    await fill(wrapper, '8111006a12')

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'GET supplier/catalog/filters',
      'GET supplier/catalog/parts?number=8111006a12',
      'POST supplier/offers',
    ])
    expect(requests.at(-1)!.body).toEqual({ part_id: 12, price: '120', quantity: null })
    expect(wrapper.getComponent(ProductsSuccessModal).props('tone')).toBe('success')
  })

  it('offers on the existing part when the number turns out to be in the catalogue', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      newPartHandler((request) =>
        request.path === 'supplier/parts'
          ? {
              status: 409,
              message: 'القطعة موجودة في الكتالوج.',
              data: { part_id: 12, status: 'active' },
            }
          : { status: 201, data: offer(52, { part: part(12) }) },
      ),
    )

    await fill(wrapper, 'NEW-2')

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: 'supplier/offers',
      body: { part_id: 12, price: '120', quantity: null },
    })
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('tone')).toBe('success')
  })

  it("puts the API's refusal under the field it is about", async () => {
    const { wrapper } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      newPartHandler(() => ({
        status: 422,
        message: 'تحقق من البيانات.',
        data: [{ quantity: ['الكمية كبيرة جدًا.'] }],
      })),
    )

    await fill(wrapper, 'NEW-3')

    expect(wrapper.text()).toContain('الكمية كبيرة جدًا.')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })

  it('puts a refused brand or country id under the brand or the country', async () => {
    const { wrapper } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      newPartHandler(() => ({
        status: 422,
        message: 'تحقق من البيانات.',
        data: [
          {
            car_brand_id: ['الماركة المختارة غير متاحة.'],
            origin_country_id: ['بلد الصنع المختار غير متاح.'],
          },
        ],
      })),
    )

    await fill(wrapper, 'NEW-4')

    /** The error line of the n-th select's field. */
    const errorOf = (index: number) =>
      wrapper
        .findAll('select')
        [index]!.element.parentElement!.parentElement!.querySelector('[role="alert"]')
        ?.textContent?.trim()
    expect(errorOf(1)).toBe('بلد الصنع المختار غير متاح.')
    expect(errorOf(2)).toBe('الماركة المختارة غير متاحة.')
    expect(wrapper.text()).not.toContain('تحقق من البيانات.')
  })

  it('edits the price of an offer opened from its link and clears its quantity', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?id=77',
      (request) =>
        request.method === 'GET'
          ? { data: offer(77, { reserved_quantity: 2 }) }
          : { data: offer(77, { price: '900.00', quantity: null }) },
    )

    expect(requests.map((request) => request.path)).toEqual(['supplier/offers/77'])
    expect(wrapper.get('h1').text()).toBe('تعديل بيانات القطعة')
    await vi.waitFor(() => expect(document.title).toBe('تعديل بيانات القطعة | بارتس اكس'))
    expect(wrapper.text()).toContain('متاح 3 + محجوز 2 بانتظار الدفع')
    await wrapper.get('input[inputmode="decimal"]').setValue('900')
    await wrapper.get('input[inputmode="numeric"]').setValue('')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'PUT',
      path: 'supplier/offers/77',
      body: { price: '900', quantity: null },
    })
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(true)
  })

  it("says so when the offer to edit is not the supplier's", async () => {
    const { wrapper } = await mountView(ProductNewView, '/dashboard/products/new?id=78', () => ({
      status: 404,
      message: 'غير موجود.',
    }))

    expect(wrapper.text()).toContain('لم نجد هذه القطعة ضمن قطع الغيار الخاصة بك')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('adds a catalogue part as an alternative with the price and quantity typed', async () => {
    const { wrapper, requests, router } = await mountView(
      ProductNewView,
      '/dashboard/products/new?alternativeFor=5',
      (request) => {
        if (request.path === 'supplier/catalog/filters') {
          return { data: filters }
        }
        if (request.path.startsWith('supplier/catalog/parts')) {
          return { data: { parts: [catalogPart(12)], meta: page(1) } }
        }
        return { message: 'تم حفظ البدائل.', data: { alternatives: [] } }
      },
    )

    expect(wrapper.get('h1').text()).toBe('اضافة بديل جديد')
    await vi.waitFor(() => expect(document.title).toBe('اضافة بديل جديد | بارتس اكس'))
    await fill(wrapper, '81110-06A12', '3')

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'GET supplier/catalog/filters',
      'GET supplier/catalog/parts?number=81110-06A12',
      'POST supplier/offers/5/alternatives',
    ])
    expect(requests.at(-1)!.body).toEqual({
      alternatives: [{ part_id: 12, price: '120', quantity: 3 }],
    })
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('message')).toBe('تمت اضافة البديل بنجاح')
    modal.vm.$emit('closed')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products?alternatives=5')
  })

  it('adds a number the catalogue lacks for review, as the alternative, in one request', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?alternativeFor=5',
      newPartHandler(() => ({
        status: 201,
        data: offer(52, { part: part(70, { number: 'NEW-5', status: 'pending' }) }),
      })),
    )

    await fill(wrapper, 'NEW-5')

    expect(requests.at(-1)).toMatchObject({ method: 'POST', path: 'supplier/parts' })
    expect(requests.at(-1)!.body).toEqual({
      number: 'NEW-5',
      name: 'رفرف أمامي',
      type: 'original',
      car_brand_id: 1,
      origin_country_id: 4,
      price: '120',
      quantity: null,
      alternative_for: 5,
    })
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('tone')).toBe('review')
  })

  it('links the existing part when the new number turns out to be in the catalogue', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?alternativeFor=5',
      newPartHandler((request) =>
        request.path === 'supplier/parts'
          ? {
              status: 409,
              message: 'القطعة موجودة في الكتالوج.',
              data: { part_id: 12, status: 'active' },
            }
          : { data: { alternatives: [] } },
      ),
    )

    await fill(wrapper, 'NEW-6')

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: 'supplier/offers/5/alternatives',
      body: { alternatives: [{ part_id: 12, price: '120' }] },
    })
    expect(wrapper.getComponent(ProductsSuccessModal).props('tone')).toBe('success')
  })

  it("puts the API's refusal of the alternative on the number", async () => {
    const { wrapper } = await mountView(
      ProductNewView,
      '/dashboard/products/new?alternativeFor=5',
      (request) => {
        if (request.path === 'supplier/catalog/filters') {
          return { data: filters }
        }
        if (request.path.startsWith('supplier/catalog/parts')) {
          return { data: { parts: [catalogPart(12)], meta: page(1) } }
        }
        return {
          status: 422,
          message: 'لا يمكن اعتماد هذه القطع كبدائل: 12.',
          data: { part_ids: [12] },
        }
      },
    )

    await fill(wrapper, '81110-06A12')

    const number = wrapper.findAll('input')[0]!
    expect(wrapper.get(`[id="${number.attributes('aria-describedby')}"]`).text()).toBe(
      'لا يمكن اعتماد هذه القطع كبدائل: 12.',
    )
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })
})
