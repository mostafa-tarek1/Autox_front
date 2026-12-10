import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { orderItem } from '@/__tests__/support/payments'
import {
  cancelOrderItems,
  collectOrders,
  isReference,
  openReturn,
  orderOf,
  partDetails,
  sellerStatus,
  toReturnRequest,
  toSellerOrders,
  withIssue,
  type ApiReturnRequest,
  type Order,
  type OrderItem,
  type OrderListEntry,
} from '@/services/api/orders'

const formatDate = (value: string | null | undefined) => `date:${value}`

function item(id: number, label: string, status: OrderItem['status'], total = 100): OrderItem {
  return {
    ...orderItem(id, total, 1),
    label,
    status,
    payment_deadline_at: status === 'available' ? `2026-12-0${id}T09:00:00Z` : null,
  }
}

function order(items: OrderItem[]): Order {
  return {
    reference: '7KQ2M9XH4P',
    status: 'open',
    status_label: 'مفتوح',
    requested_at: '2026-12-01T09:00:00Z',
    closed_at: null,
    items,
  }
}

function entry(reference: string, status: 'open' | 'closed'): OrderListEntry {
  return { reference, status } as OrderListEntry
}

describe('orders API', () => {
  it('reads pages until enough orders match, and says where to continue', async () => {
    const pages: Record<string, OrderListEntry[]> = {
      '1': [entry('A', 'closed'), entry('B', 'open')],
      '2': [entry('C', 'closed'), entry('D', 'closed')],
      '3': [entry('E', 'open')],
    }
    const { requests } = useFakeApi((request) => {
      const page = request.url.searchParams.get('page') ?? '1'
      return {
        data: { orders: pages[page], meta: { current_page: Number(page), last_page: 3, total: 5 } },
      }
    })

    const result = await collectOrders(1, 2, (found) => found.status === 'closed')

    expect(result.entries.map((found) => found.reference)).toEqual(['A', 'C', 'D'])
    expect(result.nextPage).toBe(3)
    expect(requests).toHaveLength(2)
  })

  it('stops at the last page even with fewer orders than wanted', async () => {
    useFakeApi(() => ({
      data: { orders: [entry('A', 'open')], meta: { current_page: 1, last_page: 1, total: 1 } },
    }))

    await expect(collectOrders(1, 10, () => true)).resolves.toEqual({
      entries: [entry('A', 'open')],
      nextPage: null,
    })
  })

  it('asks the server for open or closed orders only', async () => {
    const { requests } = useFakeApi(() => ({
      data: { orders: [entry('A', 'closed')], meta: { current_page: 1, last_page: 1, total: 1 } },
    }))

    await collectOrders(1, 10, (found) => found.status === 'closed', 'closed')

    expect(requests[0]?.url.searchParams.get('status')).toBe('closed')
  })

  it("takes an order's items from the list, and reads the order when the list has none", async () => {
    const { requests } = useFakeApi(() => ({ data: order([item(2, 'المورد 1', 'paid')]) }))
    const listed = { ...entry('A', 'open'), items: [item(1, 'المورد 1', 'available')] }

    await expect(orderOf(listed)).resolves.toMatchObject({ reference: 'A', items: listed.items })
    expect(requests).toHaveLength(0)

    await expect(orderOf(entry('B', 'open'))).resolves.toMatchObject({
      items: [{ id: 2 }],
    })
    expect(requests.map((request) => request.path)).toEqual(['orders/B'])
  })

  it("reads the part's type, brand and origin, when the API gives them", () => {
    expect(
      partDetails({
        id: 12,
        number: '81110-06A40',
        name: 'فانوس كامري',
        type: 'original',
        type_label: 'أصلي',
        brand: 'تويوتا',
        origin: 'اليابان',
      }),
    ).toEqual({
      type: 'original',
      brandName: 'تويوتا',
      brandLogo: undefined,
      countryName: 'اليابان',
    })
    expect(partDetails({ id: 12, number: '81110-06A40', name: 'فانوس كامري', type: null })).toEqual(
      { type: undefined, brandName: undefined, brandLogo: undefined, countryName: undefined },
    )
  })

  it("marks only the supplier whose items the troubled payment holds, with «اعادة الدفع»", () => {
    const issue = { status: 'paymentRejected' as const, payment: '6HT3Q8WKDN', itemIds: [2] }
    const sellers = toSellerOrders(
      order([item(1, 'المورد 1', 'paying'), item(2, 'المورد 2', 'paying')]),
      formatDate,
      issue,
    )

    expect(sellers.map((seller) => [seller.status, seller.retryPayment])).toEqual([
      ['awaitingPaymentConfirmation', undefined],
      ['paymentRejected', '6HT3Q8WKDN'],
    ])
    expect(withIssue('awaitingPayment', [{ id: 2 }], issue)).toEqual({ status: 'awaitingPayment' })
  })

  it('names a supplier group by what the trader can do next', () => {
    expect(sellerStatus([{ status: 'paid' }, { status: 'available' }])).toBe('awaitingPayment')
    expect(sellerStatus([{ status: 'awaiting' }, { status: 'paying' }])).toBe(
      'awaitingAvailability',
    )
    expect(sellerStatus([{ status: 'paying' }, { status: 'paid' }])).toBe(
      'awaitingPaymentConfirmation',
    )
    expect(sellerStatus([{ status: 'paid' }, { status: 'lapsed' }])).toBe('paid')
    expect(sellerStatus([{ status: 'unavailable' }])).toBe('quantityUnavailable')
    expect(sellerStatus([{ status: 'unavailable' }, { status: 'lapsed' }])).toBe(
      'quantityUnavailable',
    )
    // «سقط التأكيد» is not «الكمية غير متوفرة»: the design has no state for it.
    expect(sellerStatus([{ status: 'lapsed' }, { status: 'lapsed' }])).toBe('other')
  })

  it("shows a supplier whose items all lapsed with the API's label, and its whole amount", () => {
    const lapsed = (id: number, total: number) => ({
      ...item(id, 'المورد 1', 'lapsed', total),
      status_label: 'سقط التأكيد',
    })
    const [group, other] = toSellerOrders(
      order([lapsed(1, 50), lapsed(2, 70), item(3, 'المورد 2', 'unavailable', 30)]),
      formatDate,
    )

    expect(group).toMatchObject({ status: 'other', statusLabel: 'سقط التأكيد', total: 120 })
    expect(other).toMatchObject({
      status: 'quantityUnavailable',
      statusLabel: undefined,
      total: 30,
    })
  })

  it('groups items by «المورد N» in number order, without dropped items in the total', () => {
    const groups = toSellerOrders(
      order([
        item(1, 'المورد 10', 'available', 50),
        item(2, 'المورد 2', 'available', 100),
        item(3, 'المورد 2', 'unavailable', 70),
        item(4, 'المورد 2', 'available', 30),
      ]),
      formatDate,
    )

    expect(groups.map((group) => group.seller)).toEqual(['المورد 2', 'المورد 10'])
    expect(groups[0]).toMatchObject({
      status: 'awaitingPayment',
      total: 130,
      paymentDeadline: 'date:2026-12-02T09:00:00Z',
    })
    expect(groups[0]?.items.map((line) => line.statusLabel)).toEqual([undefined, 'متاح', undefined])
  })

  it("offers «حذف الطلب» for a supplier's cancellable items, and hides what was cancelled", () => {
    const cancellable = (entry: OrderItem) => ({ ...entry, can_cancel: true })
    const groups = toSellerOrders(
      order([
        cancellable(item(1, 'المورد 1', 'available', 50)),
        cancellable(item(2, 'المورد 1', 'awaiting', 40)),
        item(3, 'المورد 1', 'paid', 30),
        { ...item(4, 'المورد 1', 'cancelled', 20), status_label: 'ألغاه التاجر' },
        item(5, 'المورد 2', 'paid', 100),
        item(6, 'المورد 3', 'cancelled', 60),
      ]),
      formatDate,
    )

    // «المورد 3» had nothing left: it is gone, as the design's delete removes it.
    expect(groups.map((group) => group.seller)).toEqual(['المورد 1', 'المورد 2'])
    expect(groups[0]).toMatchObject({ cancellable: [1, 2], total: 120 })
    expect(groups[0]?.items.map((line) => line.id)).toEqual(['1', '2', '3'])
    expect(groups[1]?.cancellable).toEqual([])
  })

  it('knows a whole reference from part of one', () => {
    expect(isReference('7KQ2M9XH4P')).toBe(true)
    expect(isReference('7KQ2M9XH4')).toBe(false)
    expect(isReference('7kq2m9xh4p')).toBe(false)
    // 0, 1, I, L and O are not in the alphabet.
    expect(isReference('7KQ2M9XH40')).toBe(false)
  })

  it("names a return's reason in the form's words, and keeps the API's for one it does not know", () => {
    const request = (reason: ApiReturnRequest['reason'], type = 'return') =>
      ({
        reference: 'HQZMFQ7SVG',
        type: { value: type, label: type === 'return' ? 'إرجاع' : 'لم تصل' },
        reason,
        note: null,
        quantity: 1,
        status: { value: 'open', label: 'مفتوح' },
        decision_reason: null,
        refunded: null,
        created_at: '2026-11-20T06:31:00.000000Z',
        decided_at: null,
        photos: [],
      }) as ApiReturnRequest
    const part = { part: { id: 12, number: '81110-06A40', name: 'فانوس كامري' } }
    const shown = (entry: ApiReturnRequest) => toReturnRequest(entry, part, { reference: 'X' }, formatDate)

    expect(shown(request({ value: 'broken', label: 'مكسورة' }))).toMatchObject({
      reasonKey: 'returns.form.reasons.damaged',
      reason: 'مكسورة',
    })
    expect(shown(request(null, 'not_received')).reasonKey).toBe('returns.form.types.notReceived')
    expect(shown(request({ value: 'late' as never, label: 'متأخرة' }))).toMatchObject({
      reasonKey: undefined,
      reason: 'متأخرة',
    })
  })

  it("dates a return card with its order's date, the request's until the API sends it", () => {
    const request = {
      reference: 'HQZMFQ7SVG',
      type: { value: 'return', label: 'إرجاع' },
      reason: null,
      note: null,
      quantity: 1,
      status: { value: 'open', label: 'مفتوح' },
      decision_reason: null,
      refunded: null,
      created_at: '2026-11-20T06:31:00.000000Z',
      decided_at: null,
      photos: [],
    } as ApiReturnRequest
    const part = { part: { id: 12, number: '81110-06A40', name: 'فانوس كامري' } }

    const withOrderDate = toReturnRequest(
      request,
      part,
      { reference: 'X', requestedAt: '2026-11-02T09:00:00.000000Z' },
      formatDate,
    )
    expect(withOrderDate.date).toBe('date:2026-11-02T09:00:00.000000Z')
    expect(toReturnRequest(request, part, { reference: 'X' }, formatDate).date).toBe(
      'date:2026-11-20T06:31:00.000000Z',
    )
  })

  it('cancels the chosen items in one request, all or none', async () => {
    const { requests } = useFakeApi(() => ({ data: order([]) }))

    await cancelOrderItems('7KQ2M9XH4P', [21, 22])

    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      ['POST', 'orders/7KQ2M9XH4P/cancellations', { item_ids: [21, 22] }],
    ])
  })

  it('sends a return as multipart with `photos[]`, leaving out an empty note', async () => {
    const { requests } = useFakeApi(() => ({ status: 201, data: {} }))
    const photo = new File(['x'], 'broken.jpg', { type: 'image/jpeg' })

    await openReturn('7KQ2M9XH4P', 21, {
      type: 'return',
      reason: 'broken',
      note: '  ',
      quantity: 2,
      photos: [photo, photo],
    })

    const form = requests[0]?.body as FormData
    expect(requests[0]?.path).toBe('orders/7KQ2M9XH4P/items/21/returns')
    expect([...form.keys()]).toEqual(['type', 'reason', 'quantity', 'photos[]', 'photos[]'])
  })
})
