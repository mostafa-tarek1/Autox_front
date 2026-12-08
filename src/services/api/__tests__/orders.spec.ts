import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { orderItem } from '@/__tests__/support/payments'
import {
  collectOrders,
  openReturn,
  orderOf,
  partDetails,
  sellerStatus,
  stageChip,
  toSellerOrders,
  toShipments,
  withIssue,
  type Order,
  type OrderItem,
  type OrderListEntry,
  type ShipmentItem,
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

  it("words the order's stage as the design does, and keeps the API's label for the others", () => {
    expect(stageChip({ value: 'in_transit', label: 'في الطريق' })).toEqual({
      status: 'shipping',
      statusLabel: undefined,
    })
    expect(stageChip({ value: 'settled', label: 'مكتمل' })).toEqual({
      status: 'completed',
      statusLabel: undefined,
    })
    expect(stageChip({ value: 'refunded', label: 'تم الاسترداد' })).toEqual({
      status: 'paid',
      statusLabel: 'تم الاسترداد',
    })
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

  it('shows a shipment at its least advanced stage, and a line its own stage when it differs', () => {
    const shipment = (id: number, stage: ShipmentItem['stage']['value'], label: string) =>
      ({
        order_item_id: id,
        label: 'المورد 1',
        part: { id, number: `P-${id}`, name: `قطعة ${id}` },
        quantity: 1,
        refundable_quantity: 1,
        stage: { value: stage, label },
        can_request_return: stage === 'received',
        return_requests: [],
      }) as unknown as ShipmentItem

    const [first] = toShipments(order([item(1, 'المورد 1', 'paid'), item(2, 'المورد 1', 'paid')]), {
      order_reference: '7KQ2M9XH4P',
      return_policy: null,
      photo_limits: { count: 3, kb: 2048, types: ['jpg'] },
      items: [shipment(1, 'received', 'تم الاستلام'), shipment(2, 'in_transit', 'قيد الشحن')],
    })

    // In transit is a stage the design names («التجهيز والشحن»): no API label to show instead.
    expect(first).toMatchObject({ status: 'shipping', number: 1, canRequestReturn: true })
    expect(first?.statusLabel).toBeUndefined()
    expect(first?.items.map((line) => line.statusLabel)).toEqual(['تم الاستلام', undefined])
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
