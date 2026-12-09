import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, type Component } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import AddOfferDrawer from '@/components/dashboard/products/AddOfferDrawer.vue'
import AddProductsCard from '@/components/dashboard/products/AddProductsCard.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import { i18n } from '@/plugins/i18n'
import {
  toSupplierProduct,
  type CatalogImport,
  type CatalogPart,
  type SupplierOffer,
  type SupplierPart,
} from '@/services/api/supplier/products'
import CatalogView from '@/views/dashboard/products/CatalogView.vue'
import ExcelReviewView from '@/views/dashboard/products/ExcelReviewView.vue'
import ProductNewView from '@/views/dashboard/products/ProductNewView.vue'
import ProductsView from '@/views/dashboard/products/ProductsView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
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
  handler: (request: RecordedRequest) => FakeReply,
) {
  const server = useFakeApi(handler, SUPPLIER)
  const router = makeRouter()
  await router.replace(path)
  const wrapper = mount(component, {
    global: { plugins: [router, i18n, createPinia()], stubs: { teleport: true } },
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

  it('orders the page shown by price, the API taking no order', async () => {
    const { wrapper, requests } = await mountView(
      ProductsView,
      '/dashboard/products',
      offersHandler(),
    )
    await wrapper.get('select').setValue('priceAsc')

    const numbers = wrapper.findAll('li span[dir="ltr"]').map((cell) => cell.text())
    expect(numbers).toEqual(['81110-06A12', '81110-06A11'])
    expect(requests).toHaveLength(1)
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

  it('uploads the Excel file, which is the import, and follows it on the review page', async () => {
    const job: CatalogImport = {
      id: 7,
      kind: 'supplier_offers',
      original_name: 'stock.xlsx',
      status: 'queued',
      status_label: 'في الانتظار',
      summary: null,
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

  function catalogHandler(extra: (request: RecordedRequest) => FakeReply | null) {
    return (request: RecordedRequest): FakeReply => {
      if (request.path.startsWith('supplier/catalog/parts')) {
        return { data: { parts, meta: page(3) } }
      }
      return extra(request) ?? { status: 404 }
    }
  }

  it('adds one offer per picked part and keeps the refused ones picked', async () => {
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog',
      catalogHandler((request) => {
        if (request.path !== 'supplier/offers') {
          return null
        }
        const { part_id: partId } = request.body as { part_id: number }
        return partId === 1
          ? { status: 201, message: 'تم حفظ العرض.', data: offer(41, { part: part(1) }) }
          : { status: 422, message: 'لا يمكن إضافة عرض على هذه القطعة.' }
      }),
    )

    const boxes = wrapper.findAll('input[type="checkbox"]')
    expect(boxes[2]!.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('لديك عرض على هذه القطعة.')
    await boxes[0]!.setValue(true)
    await boxes[1]!.setValue(true)
    const prices = wrapper.findAll('input[inputmode="decimal"]')
    await prices[0]!.setValue('100')
    await prices[1]!.setValue('95.5')
    await wrapper.findAll('input[inputmode="numeric"]')[0]!.setValue('5')
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(
      requests.filter((request) => request.method === 'POST').map((request) => request.body),
    ).toEqual([
      { part_id: 1, price: '100', quantity: 5 },
      { part_id: 2, price: '95.5', quantity: null },
    ])
    expect(wrapper.get('[role="alert"]').text()).toBe(
      '81110-06A2: لا يمكن إضافة عرض على هذه القطعة.',
    )
    expect(wrapper.text()).toContain('تم تحديد 1 قطع')
    expect(wrapper.findAll('input[type="checkbox"]')[0]!.attributes('disabled')).toBeDefined()
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })

  it("adds the picked parts to the offer's alternatives, without prices", async () => {
    const { wrapper, requests } = await mountView(
      CatalogView,
      '/dashboard/products/catalog?alternativeFor=5',
      catalogHandler((request) =>
        request.path === 'supplier/offers/5/alternatives'
          ? { data: { alternatives: [part(9)] } }
          : null,
      ),
    )

    await wrapper.findAll('input[type="checkbox"]')[2]!.setValue(true)
    expect(wrapper.find('input[inputmode="decimal"]').exists()).toBe(false)
    await buttonWith(wrapper, 'اضافة').trigger('click')
    await flushPromises()

    expect(
      requests.slice(1).map((request) => [request.method, request.path, request.body]),
    ).toEqual([
      ['GET', 'supplier/offers/5/alternatives', undefined],
      ['PUT', 'supplier/offers/5/alternatives', { part_ids: [9, 3] }],
    ])
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(true)
  })
})

describe('«اضافة قطعة جديدة»', () => {
  async function fill(wrapper: VueWrapper, number: string) {
    vi.useFakeTimers()
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue(number)
    vi.advanceTimersByTime(400)
    await flushPromises()
    await inputs[1]!.setValue('رفرف أمامي')
    await wrapper.get('input[inputmode="decimal"]').setValue('120')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  const noParts = { data: { parts: [], meta: page(0) } }

  it('adds a part the catalogue lacks, for the admin to review', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      (request) =>
        request.path.startsWith('supplier/catalog/parts')
          ? noParts
          : {
              status: 201,
              data: offer(51, { part: part(70, { number: 'NEW-1', status: 'pending' }) }),
            },
    )

    await fill(wrapper, 'NEW-1')

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['GET', 'supplier/catalog/parts?search=NEW-1&page=1'],
      ['POST', 'supplier/parts'],
    ])
    expect(requests[1]!.body).toEqual({
      number: 'NEW-1',
      name: 'رفرف أمامي',
      type: 'original',
      brand: 'Toyota',
      origin: 'Taiwan',
      price: '120',
      quantity: null,
    })
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('tone')).toBe('review')
  })

  it('offers on the existing part when the number turns out to be in the catalogue', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new',
      (request) => {
        if (request.path.startsWith('supplier/catalog/parts')) {
          return noParts
        }
        return request.path === 'supplier/parts'
          ? {
              status: 409,
              message: 'القطعة موجودة في الكتالوج.',
              data: { part_id: 12, status: 'active' },
            }
          : { status: 201, data: offer(52, { part: part(12) }) }
      },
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
    const { wrapper } = await mountView(ProductNewView, '/dashboard/products/new', (request) =>
      request.path.startsWith('supplier/catalog/parts')
        ? noParts
        : {
            status: 422,
            message: 'تحقق من البيانات.',
            data: [{ quantity: ['الكمية كبيرة جدًا.'] }],
          },
    )

    await fill(wrapper, 'NEW-3')

    expect(wrapper.text()).toContain('الكمية كبيرة جدًا.')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
  })

  it('edits the price of an offer opened from its link and clears its quantity', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?id=77&part=81110-06A87',
      (request) =>
        request.method === 'GET'
          ? { data: { offers: [offer(77, { reserved_quantity: 2 })], meta: page(1) } }
          : { data: offer(77, { price: '900.00', quantity: null }) },
    )

    expect(requests[0]!.path).toBe('supplier/offers?search=81110-06A87&page=1')
    expect(wrapper.get('h1').text()).toBe('تعديل بيانات القطعة')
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

  it('links a catalogue part as an alternative, and refuses a number the catalogue lacks', async () => {
    const { wrapper, requests } = await mountView(
      ProductNewView,
      '/dashboard/products/new?alternativeFor=5',
      (request) => {
        if (request.path.startsWith('supplier/catalog/parts')) {
          return request.url.searchParams.get('search') === '81110-06A12'
            ? { data: { parts: [catalogPart(12)], meta: page(1) } }
            : noParts
        }
        return { data: { alternatives: [] } }
      },
    )

    expect(wrapper.get('h1').text()).toBe('اضافة بديل جديد')
    await fill(wrapper, 'MISSING-1')
    expect(wrapper.text()).toContain('البديل يجب أن يكون قطعة موجودة في الكتالوج')

    await fill(wrapper, '81110-06A12')
    expect(requests.at(-1)).toMatchObject({
      method: 'PUT',
      path: 'supplier/offers/5/alternatives',
      body: { part_ids: [12] },
    })
  })
})

describe('«مراجعة نتائج Excel»', () => {
  const processing: CatalogImport = {
    id: 7,
    kind: 'supplier_offers',
    original_name: 'stock.xlsx',
    status: 'processing',
    status_label: 'قيد المعالجة',
    summary: null,
    row_errors: [],
    row_warnings: [],
    started_at: '2026-12-09T08:00:00.000000Z',
    finished_at: null,
    created_at: '2026-12-09T08:00:00.000000Z',
  }

  it('follows the import until it is done, then lists the rows the API reported', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let reads = 0
    const { wrapper, requests } = await mountView(
      ExcelReviewView,
      '/dashboard/products/excel-review?import=7',
      () => {
        reads += 1
        return reads === 1
          ? { data: processing }
          : {
              data: {
                ...processing,
                status: 'completed',
                status_label: 'اكتمل',
                summary: {
                  rows: 120,
                  created: 80,
                  updated: 30,
                  new_parts: 6,
                  rejected: 2,
                  warnings: 1,
                },
                row_errors: [
                  { row: 14, number: 'AB-1', reason: 'السعر غير صحيح.' },
                  { row: 3, number: 'AB-2', reason: 'الكمية غير صحيحة.' },
                ],
                row_warnings: [
                  { row: 9, number: '81110-06A40', warning: 'الاسم يختلف عن الكتالوج.' },
                ],
              },
            }
      },
    )

    expect(wrapper.text()).toContain('جارٍ معالجة الملف')
    vi.advanceTimersByTime(3_000)
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/offers/imports/7',
      'supplier/offers/imports/7',
    ])
    expect(wrapper.text()).toContain('قمت بإضافة 120 قطعة')
    expect(wrapper.text()).toContain('يوجد خطأ في الصفوف رقم 3, 14')
    const rows = wrapper.findAll('li')
    expect(rows.map((row) => row.attributes('title'))).toEqual([
      'الكمية غير صحيحة.',
      'الاسم يختلف عن الكتالوج.',
      'السعر غير صحيح.',
    ])
    expect(rows[1]!.find('button').exists()).toBe(false)

    await rows[0]!.get('button').trigger('click')
    expect(wrapper.text()).toContain('يوجد خطأ في الصفوف رقم 14')
    await buttonWith(wrapper, 'تأكيد واضافة').trigger('click')
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(true)

    vi.advanceTimersByTime(10_000)
    expect(requests).toHaveLength(2)
  })

  it('says why a file was not read at all', async () => {
    const { wrapper } = await mountView(
      ExcelReviewView,
      '/dashboard/products/excel-review?import=8',
      () => ({
        data: {
          ...processing,
          id: 8,
          status: 'failed',
          status_label: 'فشل',
          summary: { failure: 'الملف بالقالب القديم؛ نزّل القالب الجديد.' },
        },
      }),
    )

    expect(wrapper.text()).toContain('الملف بالقالب القديم؛ نزّل القالب الجديد.')
    expect(buttonWith(wrapper, 'تأكيد واضافة').attributes('disabled')).toBeDefined()
  })
})
