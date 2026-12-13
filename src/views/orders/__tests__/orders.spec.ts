import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { orderItem } from '@/__tests__/support/payments'
import { i18n } from '@/plugins/i18n'
import type { Order } from '@/services/api/orders'
import OrdersView from '@/views/orders/OrdersView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
})

function order(reference: string, status: Order['status']): Order {
  return {
    reference,
    status,
    status_label: status === 'open' ? 'مفتوح' : 'مغلق',
    requested_at: '2026-12-01T09:00:00Z',
    closed_at: status === 'open' ? null : '2026-12-03T09:00:00Z',
    items: [{ ...orderItem(1, 115, 2), status: 'paid', status_label: 'مدفوع' }],
  }
}

function listOf(...orders: Order[]): FakeReply {
  return {
    data: { orders, meta: { current_page: 1, last_page: 1, total: orders.length } },
  }
}

function closedOrders(request: RecordedRequest): FakeReply {
  if (request.path === 'orders/HKG997X32V') {
    return { data: order('HKG997X32V', 'closed') }
  }
  return request.path.startsWith('orders?')
    ? listOf(order('WW77832EV5', 'closed'))
    : { status: 404 }
}

async function mountOrders(
  path: string,
  handler: (request: RecordedRequest) => FakeReply = closedOrders,
) {
  const server = useFakeApi(handler)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/orders', name: 'orders', component: OrdersView },
      { path: '/returns', name: 'returns', component: Page },
      { path: '/orders/:id/return', name: 'order-return', component: Page },
      { path: '/checkout/payment', name: 'checkout-payment', component: Page },
      { path: '/checkout/payment/bank-transfer', name: 'checkout-bank-transfer', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(OrdersView, { global: { plugins: [router, i18n, createPinia()] } })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, router, wrapper }
}

/** Each order card is labelled «رقم الطلب: N». */
function orderNumbers(wrapper: VueWrapper): string[] {
  return wrapper
    .findAll('article[aria-label]')
    .map((card) => card.attributes('aria-label')!.split(' ').at(-1)!)
}

describe('«تفاصيل الطلب» in the orders list', () => {
  it('shows the one order on its own tab, its number in the search box', async () => {
    const { wrapper, router, requests } = await mountOrders('/orders?order=HKG997X32V')

    // A closed order belongs under «الطلبات المنتهية»: the tab follows it, the order is read once.
    expect(router.currentRoute.value.query).toEqual({ order: 'HKG997X32V', tab: 'previous' })
    expect(requests.map((request) => request.path)).toEqual(['orders/HKG997X32V'])
    expect(orderNumbers(wrapper)).toEqual(['HKG997X32V'])
    expect(wrapper.get<HTMLInputElement>('input[type="search"]').element.value).toBe('HKG997X32V')
  })

  it('goes back to the whole list once another number is typed', async () => {
    const { wrapper, router, requests } = await mountOrders('/orders?order=HKG997X32V')

    await wrapper.get('input[type="search"]').setValue('WW7')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ tab: 'previous' })
    expect(requests.at(-1)?.path).toBe('orders?page=1&status=closed&search=WW7')
    expect(orderNumbers(wrapper)).toEqual(['WW77832EV5'])
  })
})

/** An open order: «المورد 1» waits for payment and can be deleted, «المورد 2» is paid. */
function openOrder(): Order {
  const base = order('7KQ2M9XH4P', 'open')
  const paid = base.items[0]!
  return {
    ...base,
    items: [
      { ...paid, id: 21, status: 'available', status_label: 'متاح', can_cancel: true },
      { ...paid, id: 22, status: 'awaiting', status_label: 'بانتظار الرد', can_cancel: true },
      { ...paid, id: 23, label: 'المورد 2' },
    ],
  }
}

function bins(wrapper: VueWrapper) {
  return wrapper.findAll('button[aria-label^="حذف طلب"]')
}

describe('«حذف الطلب» on a seller', () => {
  it("cancels the seller's unpaid items once asked, and leaves the paid ones", async () => {
    const cancelled = openOrder()
    cancelled.items = cancelled.items.map((item) =>
      item.can_cancel
        ? { ...item, status: 'cancelled', status_label: 'ألغاه التاجر', can_cancel: false }
        : item,
    )
    const { wrapper, requests } = await mountOrders('/orders', (request) =>
      request.method === 'POST'
        ? { message: 'تم إلغاء القطع.', data: cancelled }
        : listOf(openOrder()),
    )

    expect(bins(wrapper).map((bin) => bin.attributes('aria-label'))).toEqual([
      'حذف طلب الشركة رقم 1',
    ])
    await bins(wrapper)[0]!.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('حذف طلب الشركة رقم 1؟')
    expect(requests.filter((request) => request.method === 'POST')).toEqual([])

    const confirm = [...document.body.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'نعم، احذف الطلب',
    )
    confirm?.click()
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: 'orders/7KQ2M9XH4P/cancellations',
      body: { item_ids: [21, 22] },
    })
    // Only «المورد 2» is left, paid: no bin, and the dialog is closed.
    const card = wrapper.get('article').text()
    expect(card).toContain('الشركة رقم 2')
    expect(card).not.toContain('الشركة رقم 1')
    expect(bins(wrapper)).toEqual([])
    expect(document.body.textContent).not.toContain('حذف طلب الشركة رقم 1؟')
  })

  it('reads the order again and says why when the server refuses', async () => {
    const paidMeanwhile = openOrder()
    paidMeanwhile.items = paidMeanwhile.items.map((item) => ({
      ...item,
      status: 'paid',
      status_label: 'مدفوع',
      can_cancel: false,
    }))
    const { wrapper, requests } = await mountOrders('/orders', (request) => {
      if (request.method === 'POST') {
        return {
          status: 422,
          message: 'لا يمكن إلغاء بعض هذه القطع: دُفعت أو قيد الدفع أو انتهت حالتها.',
          data: { code: 'items_not_cancellable', item_ids: [21] },
        }
      }
      return request.path === 'orders/7KQ2M9XH4P' ? { data: paidMeanwhile } : listOf(openOrder())
    })

    await bins(wrapper)[0]!.trigger('click')
    await flushPromises()
    ;[...document.body.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'نعم، احذف الطلب')
      ?.click()
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('orders/7KQ2M9XH4P')
    expect(document.body.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe(
      'لا يمكن إلغاء بعض هذه القطع: دُفعت أو قيد الدفع أو انتهت حالتها.',
    )
    expect(bins(wrapper)).toEqual([])
  })
})

/** Ten open orders, with more on a second page. */
function firstOfTwoPages(request: RecordedRequest): FakeReply {
  const orders = Array.from({ length: 10 }, (_, index) => order(`7KQ2M9XH${index}A`, 'open'))
  return request.path.startsWith('orders?')
    ? { data: { orders, meta: { current_page: 1, last_page: 2, total: 20 } } }
    : { status: 404 }
}

function loadMoreButton(wrapper: VueWrapper) {
  return wrapper.findAll('button').find((button) => button.text() === 'عرض المزيد')
}

describe('searching the orders', () => {
  it('reads a whole reference typed with «#» and shows it on its own tab, whatever page it is on', async () => {
    const { wrapper, router, requests } = await mountOrders('/orders')

    await wrapper.get('input[type="search"]').setValue('#hkg997x32v ')
    await flushPromises()
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ order: 'HKG997X32V', tab: 'previous' })
    expect(requests.map((request) => request.path)).toContain('orders/HKG997X32V')
    expect(orderNumbers(wrapper)).toEqual(['HKG997X32V'])
    // The box keeps what was typed.
    expect(wrapper.get<HTMLInputElement>('input[type="search"]').element.value).toBe('#hkg997x32v ')
  })

  it('searches all the orders on the tab through the API once typing pauses', async () => {
    const { wrapper, requests } = await mountOrders('/orders', (request) => {
      if (!request.path.startsWith('orders?')) {
        return { status: 404 }
      }
      const search = request.url.searchParams.get('search')
      if (!search) {
        return firstOfTwoPages(request)
      }
      // The server drops «#» and spaces and ignores case; the box's text goes as typed.
      return {
        data: {
          orders: [order('WW77832EV5', 'open')],
          meta: { current_page: 1, last_page: 1, total: 1 },
        },
      }
    })
    expect(orderNumbers(wrapper)).toHaveLength(10)
    expect(loadMoreButton(wrapper)).toBeDefined()
    vi.useFakeTimers()

    await wrapper.get('input[type="search"]').setValue('#w')
    await wrapper.get('input[type="search"]').setValue('#ww7 ')
    vi.advanceTimersByTime(300)
    vi.useRealTimers()
    await flushPromises()

    const searches = requests.map((request) => request.url.searchParams.get('search'))
    expect(searches).toEqual([null, 'WW7'])
    expect(orderNumbers(wrapper)).toEqual(['WW77832EV5'])
    expect(loadMoreButton(wrapper)).toBeUndefined()

    // Clearing the box reads the whole tab again.
    vi.useFakeTimers()
    await wrapper.get('input[type="search"]').setValue('')
    vi.advanceTimersByTime(300)
    vi.useRealTimers()
    await flushPromises()
    expect(orderNumbers(wrapper)).toHaveLength(10)
  })

  it('says there are no orders, not that none match, while nothing is searched', async () => {
    const { wrapper } = await mountOrders('/orders', () => listOf())

    expect(wrapper.text()).toContain('لا توجد طلبات')
    expect(wrapper.text()).not.toContain('لا توجد طلبات مطابقة')
    expect(loadMoreButton(wrapper)).toBeUndefined()

    await wrapper.get('input[type="search"]').setValue('WW7')
    expect(wrapper.text()).toContain('لا توجد طلبات مطابقة')
  })
})

describe('a supplier whose items all lapsed', () => {
  it("shows the API's label, not «الكمية غير متوفرة», and the group's amount", async () => {
    const lapsed = order('HKG997X32V', 'closed')
    lapsed.items = [{ ...orderItem(1, 115, 1), status: 'lapsed', status_label: 'سقط التأكيد' }]
    const { wrapper } = await mountOrders('/orders?tab=previous', () => listOf(lapsed))

    const card = wrapper.get('article').text()
    expect(card).not.toContain('الكمية غير متوفرة')
    expect(card).toMatch(/سقط التأكيد.*الاجمالي:\s*115/s)
    expect(card).toContain('قطعة واحدة')
  })
})

describe('«عرض سياسة استرجاع المنتجات»', () => {
  function policyServer(policy: FakeReply) {
    return (request: RecordedRequest): FakeReply =>
      request.path === 'orders/WW77832EV5/shipments'
        ? policy
        : listOf(order('WW77832EV5', 'closed'))
  }

  async function openPolicy(wrapper: VueWrapper): Promise<HTMLElement> {
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'عرض سياسة استرجاع المنتجات')!
      .trigger('click')
    await flushPromises()
    return document.body.querySelector<HTMLElement>('[role="dialog"]')!
  }

  it("shows the admin's policy from the order's shipments, line by line", async () => {
    const { wrapper, requests } = await mountOrders(
      '/orders?tab=previous',
      policyServer({
        data: {
          order_reference: 'WW77832EV5',
          return_policy: 'يحق لك طلب الإرجاع خلال 7 أيام من الاستلام.\nأرفق صورًا واضحة.',
          photo_limits: { count: 3, kb: 5120, types: ['jpg', 'png', 'pdf'] },
          items: [],
        },
      }),
    )

    const dialog = await openPolicy(wrapper)

    expect(requests.at(-1)?.path).toBe('orders/WW77832EV5/shipments')
    const text = dialog.querySelector('p.whitespace-pre-line')
    expect(text?.textContent).toBe('يحق لك طلب الإرجاع خلال 7 أيام من الاستلام.\nأرفق صورًا واضحة.')
    expect(dialog.textContent).not.toContain('شروط قبول طلب الاسترجاع')
  })

  it('falls back to the fixed text, its points bulleted, when the API has none', async () => {
    const { wrapper } = await mountOrders('/orders?tab=previous', policyServer({ status: 500 }))

    const dialog = await openPolicy(wrapper)

    expect(dialog.textContent).toContain('شروط قبول طلب الاسترجاع')
    expect(dialog.querySelector('ul')?.className).toBe('list-disc ps-5')
  })
})
