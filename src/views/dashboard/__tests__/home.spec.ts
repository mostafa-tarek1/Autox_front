import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import DashboardStats from '@/components/dashboard/DashboardStats.vue'
import SupplierOrdersTable from '@/components/dashboard/home/SupplierOrdersTable.vue'
import { i18n } from '@/plugins/i18n'
import type {
  AvailabilityRequestItem,
  AvailabilityRequestSummary,
} from '@/services/api/supplier/availability'
import type { Shipment, ShipmentSummary } from '@/services/api/supplier/shipments'
import { SUPPLIER_TOKEN_STORAGE_KEY } from '@/stores/supplierSession'
import DashboardHomeView from '@/views/dashboard/DashboardHomeView.vue'
import DashboardWelcomeView from '@/views/dashboard/DashboardWelcomeView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  localStorage.removeItem(SUPPLIER_TOKEN_STORAGE_KEY)
  vi.useRealTimers()
})

function meta(total: number, page = 1) {
  return { current_page: page, last_page: Math.max(1, Math.ceil(total / 20)), total }
}

const awaitingRequest: AvailabilityRequestSummary = {
  id: 9,
  number: '7KQ2M9XH4P',
  status: 'awaiting_reply',
  status_label: 'بانتظار رد المورد',
  response_deadline_at: '2099-12-09T14:00:00.000000Z',
  replied_at: null,
  payment_deadline_at: null,
  can_reply: true,
  items_count: 2,
  created_at: '2026-12-02T08:00:00.000000Z',
  total: '530.00',
}

const receivedShipment: ShipmentSummary = {
  id: 1,
  number: '3EHMP66ZQ7',
  paid_at: '2026-12-01T06:30:00.000000Z',
  receipt_due_at: '2026-12-04T06:30:00.000000Z',
  items_count: 1,
  has_in_transit_items: false,
  total: '2000.00',
  stage: { value: 'received', label: 'مستلم' },
}

const lamp = {
  id: 12,
  number: '81110-06A40',
  name: 'فانوس كامري',
  type: 'original' as const,
  type_label: 'أصلي',
  brand: 'تويوتا',
  brand_logo: null,
  origin: 'اليابان',
}

const receivedShipmentDetails: Shipment = {
  ...receivedShipment,
  shipping: {
    organization_name: 'مؤسسة تجريبية',
    trader_name: 'تاجر تجريبي',
    phone: '+966500000000',
    city: 'الرياض',
    address: 'حي تجريبي',
  },
  items: [
    {
      id: 1,
      part: lamp,
      quantity: 2,
      unit_price: '1000.00',
      line_total: '2000.00',
      unit_net: '950.00',
      line_net: '1900.00',
      stage: { value: 'received', label: 'مستلم' },
      cancel_cause: null,
      can_report_out_of_stock: false,
    },
  ],
}

/** A supplier with one request awaiting its reply and one received shipment. */
function activeSupplier(request: RecordedRequest): FakeReply {
  switch (request.path) {
    case 'supplier/availability-requests?page=1':
      return { data: { requests: [awaitingRequest], meta: meta(1) } }
    case 'supplier/shipments?page=1':
      return { data: { shipments: [receivedShipment], meta: meta(1) } }
    case 'supplier/shipments/1':
      return { data: receivedShipmentDetails }
    case 'supplier/stats':
      return { data: { orders_count: 14, total_sales: '12500.00' } }
    case 'supplier/wallet':
      return { data: { restricted: '50.00', withdrawable: '250.00' } }
    case 'supplier/offers?page=1':
      return { data: { offers: [], meta: meta(3) } }
    default:
      return { status: 404, message: 'غير موجود.' }
  }
}

/** Both lists answer whatever they are asked, with the rows above. */
function anyListPage(request: RecordedRequest): FakeReply {
  if (request.path.startsWith('supplier/availability-requests?')) {
    return { data: { requests: [awaitingRequest], meta: meta(45) } }
  }
  if (request.path.startsWith('supplier/shipments?')) {
    return { data: { shipments: [receivedShipment], meta: meta(1) } }
  }
  return activeSupplier(request)
}

const listCalls = (requests: RecordedRequest[]) =>
  requests
    .map((sent) => sent.path)
    .filter((path) => /^supplier\/(availability-requests|shipments)\?/.test(path))
    .sort()

async function mountView(
  component: typeof DashboardHomeView | typeof DashboardWelcomeView,
  path: string,
  handler: (request: RecordedRequest) => FakeReply,
) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/welcome', name: 'dashboard-welcome', component: Page },
      { path: '/dashboard/products/new', name: 'dashboard-product-new', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(component, {
    global: { plugins: [router, i18n] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

describe('«الطلبات» (supplier home)', () => {
  it('opens the shipment of an SMS link in the drawer, then drops it from the address', async () => {
    localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, 'supplier-token')
    const { wrapper, requests, router } = await mountView(
      DashboardHomeView,
      '/dashboard?shipment=1',
      activeSupplier,
    )

    expect(requests.map((request) => request.path)).toContain('supplier/shipments/1')
    const drawer = document.body.querySelector('[role="dialog"]')
    expect(drawer?.textContent).toContain('#3EHMP66ZQ7')
    expect(drawer?.textContent).toContain('فانوس كامري')
    expect(router.currentRoute.value.query).toEqual({})
    expect(wrapper.findComponent(SupplierOrdersTable).exists()).toBe(true)
  })

  it('leaves an SMS link to the sign-in while signed out, the shipment kept in the address', async () => {
    const { requests, router } = await mountView(
      DashboardHomeView,
      '/dashboard?shipment=1',
      () => ({
        status: 401,
        message: 'غير مصرح.',
      }),
    )

    expect(requests.map((request) => request.path)).not.toContain('supplier/shipments/1')
    expect(router.currentRoute.value.fullPath).toBe('/dashboard?shipment=1')
  })

  it("lists the requests and the shipments, newest first, with the supplier's token", async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    expect(
      requests.every((sent) => sent.headers.get('Authorization') === 'Bearer supplier-token'),
    ).toBe(true)
    const table = wrapper.getComponent(SupplierOrdersTable)
    expect(table.props('orders').map((row) => [row.number, row.status])).toEqual([
      ['7KQ2M9XH4P', 'awaitingResponse'],
      // The shipment's stage as the list sends it (025 §7).
      ['3EHMP66ZQ7', 'inReturnPeriod'],
    ])
    const text = table.text()
    expect(text).toContain('بانتظار ردك')
    expect(text).toContain('في مدة الارجاع')
    // Dates: the request's arrival, the shipment's payment; totals at the supplier's price.
    expect(text).toContain('02/12/2026')
    expect(text).toContain('01/12/2026')
    expect(text).toContain('530.00')
    expect(text).toContain('2000.00')
    expect(text).not.toContain('—')
    // No supplier endpoint cancels an order.
    expect(text).not.toContain('الغاء')
  })

  it('reads the orders again in the new language, for the API to label them in it', async () => {
    const { requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)
    const lists = () =>
      requests.filter((sent) => /^supplier\/(availability-requests|shipments)\?/.test(sent.path))
    expect(lists().map((sent) => sent.headers.get('Accept-Language'))).toEqual(['ar', 'ar'])

    i18n.global.locale.value = 'en'
    await flushPromises()
    i18n.global.locale.value = 'ar'
    await flushPromises()

    expect(lists().map((sent) => sent.headers.get('Accept-Language'))).toEqual([
      'ar',
      'ar',
      'en',
      'en',
      'ar',
      'ar',
    ])
  })

  it('fills the tiles from the stats and the wallet (025 §5)', async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    expect(requests.map((sent) => sent.path)).toContain('supplier/stats')
    const tiles = wrapper.getComponent(DashboardStats)
    expect(tiles.props('stats')).toEqual({
      ordersCount: 14,
      totalSales: 12500,
      pendingBalance: 50,
      withdrawableBalance: 250,
    })
    expect(tiles.text()).toContain('14')
    expect(tiles.text()).not.toContain('—')
  })

  it('keeps «—» on the figures when the stats fail, and still shows the balances', async () => {
    const { wrapper } = await mountView(DashboardHomeView, '/dashboard', (request) =>
      request.path === 'supplier/stats'
        ? { status: 500, message: 'خطأ في الخادم.' }
        : activeSupplier(request),
    )

    expect(wrapper.getComponent(DashboardStats).props('stats')).toEqual({
      ordersCount: null,
      totalSales: null,
      pendingBalance: 50,
      withdrawableBalance: 250,
    })
  })

  it("opens a shipment with the trader's shipping details and its parts", async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    const rows = wrapper.getComponent(SupplierOrdersTable).findAll('tbody tr')
    await rows[1]?.get('button').trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('supplier/shipments/1')
    const drawer = document.body.textContent ?? ''
    expect(drawer).toContain('تاجر تجريبي')
    expect(drawer).toContain('+966500000000')
    expect(drawer).toContain('حي تجريبي، الرياض')
    expect(drawer).toContain('تويوتا')
    expect(drawer).toContain('اليابان')
    expect(wrapper.getComponent(SupplierOrdersTable).props('orders')[1]?.status).toBe(
      'inReturnPeriod',
    )
  })

  it('answers an availability request from the drawer, every part at once', async () => {
    const parts: AvailabilityRequestItem[] = [
      {
        id: 21,
        part: lamp,
        quantity: 2,
        unit_price: '225.00',
        line_total: '450.00',
        status: 'awaiting',
        status_label: 'بانتظار الرد',
      },
      {
        id: 22,
        part: { ...lamp, id: 13, number: '04465-33450', name: 'فحمات فرامل' },
        quantity: 1,
        unit_price: '80.00',
        line_total: '80.00',
        status: 'awaiting',
        status_label: 'بانتظار الرد',
      },
    ]
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (request.path === 'supplier/availability-requests/9') {
        return { data: { ...awaitingRequest, items: parts } }
      }
      if (request.path === 'supplier/availability-requests/9/reply') {
        return {
          message: 'سُجّل ردك على الطلب. شكرًا لك.',
          data: {
            ...awaitingRequest,
            status: 'replied',
            status_label: 'تم الرد',
            can_reply: false,
            payment_deadline_at: '2099-12-10T14:00:00.000000Z',
            items: [
              { ...parts[0]!, status: 'available', status_label: 'متوفرة' },
              { ...parts[1]!, status: 'unavailable', status_label: 'غير متوفرة' },
            ],
          },
        }
      }
      return activeSupplier(request)
    })

    const rows = wrapper.getComponent(SupplierOrdersTable).findAll('tbody tr')
    await rows[0]?.get('button').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('450.00')
    const switches = Array.from(document.body.querySelectorAll<HTMLElement>('[role="switch"]'))
    expect(switches).toHaveLength(2)
    switches[1]!.click()
    await flushPromises()
    const confirm = Array.from(document.body.querySelectorAll<HTMLElement>('button')).find(
      (button) => button.textContent?.includes('تأكيد التوفر'),
    )
    confirm!.click()
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: 'supplier/availability-requests/9/reply',
      body: {
        items: [
          { id: 21, available: true },
          { id: 22, available: false },
        ],
      },
    })
    expect(requests.at(-1)?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(document.body.textContent).toContain('سُجّل ردك على الطلب. شكرًا لك.')
    expect(document.body.querySelectorAll('[role="switch"]')).toHaveLength(0)
    expect(wrapper.getComponent(SupplierOrdersTable).props('orders')[0]?.status).toBe(
      'awaitingPayment',
    )
  })

  it('cancels a request the API lets the supplier call off, once confirmed (025 §15)', async () => {
    const cancellable = { ...awaitingRequest, can_cancel: true }
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (request.path === 'supplier/availability-requests?page=1') {
        return { data: { requests: [cancellable], meta: meta(1) } }
      }
      if (request.path === 'supplier/availability-requests/9/cancel') {
        return {
          message: 'تم إلغاء الطلب وإبلاغ التاجر.',
          data: {
            ...awaitingRequest,
            status: 'replied',
            status_label: 'تم الرد',
            can_reply: false,
            can_cancel: false,
            items: [],
          },
        }
      }
      return activeSupplier(request)
    })
    const table = () => wrapper.getComponent(SupplierOrdersTable)
    const cancelButtons = () =>
      table()
        .findAll('button')
        .filter((button) => button.text() === 'الغاء')

    // The shipment (paid) has no «الغاء»; the request has one.
    expect(cancelButtons()).not.toHaveLength(0)
    expect(
      table()
        .props('orders')
        .map((order) => order.cancellable),
    ).toEqual([true, false])

    await cancelButtons()[0]!.trigger('click')
    await flushPromises()
    expect(requests.some((sent) => sent.method === 'POST')).toBe(false)
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1)!
    expect(dialog.textContent).toContain('هل تريد الغاء هذا الطلب؟')
    ;[...dialog.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'نعم')!
      .click()
    await flushPromises()

    expect(requests.filter((sent) => sent.method === 'POST')).toMatchObject([
      { path: 'supplier/availability-requests/9/cancel' },
    ])
    expect(document.body.textContent).toContain('تم إلغاء الطلب وإبلاغ التاجر.')
    expect(table().props('orders')[0]).toMatchObject({ cancellable: false })
    expect(cancelButtons()).toHaveLength(0)
  })

  it("shows the API's refusal to cancel and reads the orders again", async () => {
    let refused = false
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (request.path === 'supplier/availability-requests?page=1') {
        return {
          data: { requests: [{ ...awaitingRequest, can_cancel: !refused }], meta: meta(1) },
        }
      }
      if (request.path === 'supplier/availability-requests/9/cancel') {
        refused = true
        return {
          status: 409,
          message: 'بدأ التاجر دفع هذا الطلب، فلا يمكن إلغاؤه.',
          data: { code: 'payment_started' },
        }
      }
      return activeSupplier(request)
    })
    const table = () => wrapper.getComponent(SupplierOrdersTable)

    const cancel = table()
      .findAll('button')
      .find((button) => button.text() === 'الغاء')!
    await cancel.trigger('click')
    await flushPromises()
    ;[...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
      .find((button) => button.textContent?.trim() === 'نعم')!
      .click()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('بدأ التاجر دفع هذا الطلب، فلا يمكن إلغاؤه.')
    expect(
      requests.filter((sent) => sent.path === 'supplier/availability-requests?page=1'),
    ).toHaveLength(2)
    expect(table().props('orders')[0]).toMatchObject({ cancellable: false })
  })

  it('sends the sort to both lists, from the first page', async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', anyListPage)
    const table = wrapper.getComponent(SupplierOrdersTable)
    expect(table.props('lastPage')).toBe(3)
    requests.splice(0)
    table.vm.$emit('update:page', 3)
    await flushPromises()
    // The shipments have one page: their third is not asked for.
    expect(listCalls(requests)).toEqual(['supplier/availability-requests?page=3'])

    requests.splice(0)
    table.vm.$emit('update:sort', 'highest')
    await flushPromises()

    expect(listCalls(requests)).toEqual([
      'supplier/availability-requests?page=1&sort=highest',
      'supplier/shipments?page=1&sort=highest',
    ])
    expect(table.props('page')).toBe(1)
  })

  it('sends the search to both lists once typing stops, without «#»', async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', anyListPage)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    requests.splice(0)

    const box = wrapper.get('input[type="search"]')
    await box.setValue('#3e')
    vi.advanceTimersByTime(100)
    await box.setValue('#3ehm ')
    vi.advanceTimersByTime(299)
    await flushPromises()
    expect(listCalls(requests)).toEqual([])

    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(listCalls(requests)).toEqual([
      'supplier/availability-requests?page=1&search=3ehm',
      'supplier/shipments?page=1&search=3ehm',
    ])
    expect(box.attributes('maxlength')).toBe('50')
  })

  it("says what failed, with the server's message, and reads again", async () => {
    let failing = true
    const { wrapper } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (failing && request.path.startsWith('supplier/shipments')) {
        return { status: 403, message: 'حسابك موقوف.', data: { status: 'suspended' } }
      }
      return activeSupplier(request)
    })
    const table = wrapper.getComponent(SupplierOrdersTable)
    expect(table.text()).toContain('حسابك موقوف.')

    failing = false
    await table
      .findAll('button')
      .find((button) => button.text().includes('المحاولة'))
      ?.trigger('click')
    await flushPromises()
    expect(table.props('orders')).toHaveLength(2)
  })

  it('sends a supplier with no offer and no order to the welcome screen', async () => {
    const { router } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (request.path === 'supplier/availability-requests?page=1') {
        return { data: { requests: [], meta: meta(0) } }
      }
      if (request.path === 'supplier/shipments?page=1') {
        return { data: { shipments: [], meta: meta(0) } }
      }
      if (request.path === 'supplier/offers?page=1') {
        return { data: { offers: [], meta: meta(0) } }
      }
      return activeSupplier(request)
    })

    expect(router.currentRoute.value.name).toBe('dashboard-welcome')
  })
})

describe('«ترحيب» (supplier welcome)', () => {
  it('shows the figures and balances of a new supplier', async () => {
    const { wrapper, router } = await mountView(
      DashboardWelcomeView,
      '/dashboard/welcome',
      (request) => {
        if (request.path === 'supplier/stats') {
          return { data: { orders_count: 0, total_sales: '0.00' } }
        }
        if (request.path === 'supplier/wallet') {
          return { data: { restricted: '0.00', withdrawable: '0.00' } }
        }
        return { data: { offers: [], requests: [], shipments: [], meta: meta(0) } }
      },
    )

    expect(router.currentRoute.value.name).toBe('dashboard-welcome')
    expect(wrapper.getComponent(DashboardStats).props('stats')).toEqual({
      ordersCount: 0,
      totalSales: 0,
      pendingBalance: 0,
      withdrawableBalance: 0,
    })
  })

  it('sends a supplier that has orders to them', async () => {
    const { router } = await mountView(DashboardWelcomeView, '/dashboard/welcome', activeSupplier)

    expect(router.currentRoute.value.name).toBe('dashboard')
  })
})
