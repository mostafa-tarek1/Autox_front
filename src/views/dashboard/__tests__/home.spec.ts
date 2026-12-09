import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import DashboardStats from '@/components/dashboard/DashboardStats.vue'
import SupplierOrdersTable from '@/components/dashboard/home/SupplierOrdersTable.vue'
import { i18n } from '@/plugins/i18n'
import type { AvailabilityRequestSummary } from '@/services/api/supplier/availability'
import type { Shipment, ShipmentSummary } from '@/services/api/supplier/shipments'
import { SUPPLIER_TOKEN_STORAGE_KEY } from '@/stores/supplierSession'
import DashboardHomeView from '@/views/dashboard/DashboardHomeView.vue'
import DashboardWelcomeView from '@/views/dashboard/DashboardWelcomeView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  localStorage.removeItem(SUPPLIER_TOKEN_STORAGE_KEY)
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
}

const receivedShipment: ShipmentSummary = {
  id: 1,
  number: '3EHMP66ZQ7',
  paid_at: '2026-12-01T06:30:00.000000Z',
  receipt_due_at: '2026-12-04T06:30:00.000000Z',
  items_count: 1,
  has_in_transit_items: false,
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
      part: { number: '81110-06A40', name: 'فانوس كامري' },
      quantity: 2,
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
    case 'supplier/wallet':
      return { data: { restricted: '50.00', withdrawable: '250.00' } }
    case 'supplier/offers?page=1':
      return { data: { offers: [], meta: meta(3) } }
    default:
      return { status: 404, message: 'غير موجود.' }
  }
}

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
    const { requests, router } = await mountView(DashboardHomeView, '/dashboard?shipment=1', () => ({
      status: 401,
      message: 'غير مصرح.',
    }))

    expect(requests.map((request) => request.path)).not.toContain('supplier/shipments/1')
    expect(router.currentRoute.value.fullPath).toBe('/dashboard?shipment=1')
  })

  it("lists the requests then the shipments, with the supplier's token", async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    expect(
      requests.every((sent) => sent.headers.get('Authorization') === 'Bearer supplier-token'),
    ).toBe(true)
    const table = wrapper.getComponent(SupplierOrdersTable)
    expect(table.props('orders').map((row) => [row.number, row.status])).toEqual([
      ['7KQ2M9XH4P', 'awaitingResponse'],
      ['3EHMP66ZQ7', null],
    ])
    const text = table.text()
    expect(text).toContain('بانتظار ردك')
    expect(text).toContain('01/12/2026')
    // No supplier endpoint cancels an order.
    expect(text).not.toContain('الغاء')
  })

  it('shows the balances from the wallet and «—» for what no endpoint gives', async () => {
    const { wrapper } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    expect(wrapper.getComponent(DashboardStats).props('stats')).toEqual({
      ordersCount: null,
      totalSales: null,
      pendingBalance: 50,
      withdrawableBalance: 250,
    })
    expect(wrapper.getComponent(DashboardStats).text()).toContain('—')
  })

  it("opens a shipment with the trader's shipping details, and its row takes its stage", async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', activeSupplier)

    const rows = wrapper.getComponent(SupplierOrdersTable).findAll('tbody tr')
    await rows[1]?.get('button').trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('supplier/shipments/1')
    const drawer = document.body.textContent ?? ''
    expect(drawer).toContain('تاجر تجريبي')
    expect(drawer).toContain('+966500000000')
    expect(drawer).toContain('حي تجريبي، الرياض')
    expect(wrapper.getComponent(SupplierOrdersTable).props('orders')[1]?.status).toBe(
      'inReturnPeriod',
    )
  })

  it('answers an availability request from the drawer, every part at once', async () => {
    const parts = [
      {
        id: 21,
        part: { number: '81110-06A40', name: 'فانوس كامري' },
        quantity: 2,
        status: 'awaiting' as const,
        status_label: 'بانتظار الرد',
      },
      {
        id: 22,
        part: { number: '04465-33450', name: 'فحمات فرامل' },
        quantity: 1,
        status: 'awaiting' as const,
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
            items: parts,
          },
        }
      }
      return activeSupplier(request)
    })

    const rows = wrapper.getComponent(SupplierOrdersTable).findAll('tbody tr')
    await rows[0]?.get('button').trigger('click')
    await flushPromises()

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

  it('reads «الأقدم» from the last pages back', async () => {
    const { wrapper, requests } = await mountView(DashboardHomeView, '/dashboard', (request) => {
      if (request.path.startsWith('supplier/availability-requests?page=')) {
        const page = Number(request.url.searchParams.get('page'))
        return { data: { requests: [{ ...awaitingRequest, id: page }], meta: meta(45, page) } }
      }
      if (request.path === 'supplier/shipments?page=1') {
        return { data: { shipments: [receivedShipment], meta: meta(1) } }
      }
      return activeSupplier(request)
    })
    const table = wrapper.getComponent(SupplierOrdersTable)
    expect(table.props('lastPage')).toBe(3)

    requests.splice(0)
    table.vm.$emit('update:sort', 'oldest')
    await flushPromises()

    expect(requests.map((sent) => sent.path).sort()).toEqual([
      'supplier/availability-requests?page=3',
      'supplier/shipments?page=1',
    ])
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
  it('shows no orders and no sales for a new supplier, and its balances', async () => {
    const { wrapper, router } = await mountView(
      DashboardWelcomeView,
      '/dashboard/welcome',
      (request) => {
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
