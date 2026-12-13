import { describe, expect, it, vi } from 'vitest'

import type { SupplierOrder } from '@/components/dashboard/home/supplierOrders'
import {
  fromRequest,
  fromShipment,
  mergeOrders,
  readPage,
  requestDetails,
  shipmentDetails,
} from '@/components/dashboard/home/supplierOrders'
import { i18n } from '@/plugins/i18n'
import type {
  AvailabilityRequest,
  AvailabilityRequestSummary,
  SupplierOrderPart,
} from '@/services/api/supplier/availability'
import type {
  Labelled,
  Shipment,
  ShipmentItem,
  ShipmentStage,
} from '@/services/api/supplier/shipments'
import type { PageMeta } from '@/services/api/types'

const NOW = new Date('2026-12-09T12:00:00Z')

function part(id: number, overrides: Partial<SupplierOrderPart> = {}): SupplierOrderPart {
  return {
    id,
    number: `P-${id}`,
    name: `قطعة ${id}`,
    type: 'original',
    type_label: 'أصلي',
    brand: 'تويوتا',
    brand_logo: null,
    origin: 'اليابان',
    ...overrides,
  }
}

function request(overrides: Partial<AvailabilityRequestSummary>): AvailabilityRequestSummary {
  return {
    id: 9,
    number: '7KQ2M9XH4P',
    status: 'awaiting_reply',
    status_label: 'بانتظار رد المورد',
    response_deadline_at: '2026-12-09T14:00:00.000000Z',
    replied_at: null,
    payment_deadline_at: null,
    can_reply: true,
    items_count: 1,
    created_at: '2026-12-09T08:00:00.000000Z',
    total: '450.00',
    ...overrides,
  }
}

const LABELS: Record<ShipmentStage, string> = {
  in_transit: 'في الطريق',
  received: 'مستلم',
  settled: 'مسوّى',
  cancelled: 'ملغى',
  on_hold: 'موقوف',
  refunded: 'مسترد',
}

const stage = (value: ShipmentStage): Labelled<ShipmentStage> => ({ value, label: LABELS[value] })

function item(id: number, value: ShipmentStage): ShipmentItem {
  return {
    id,
    part: part(id),
    quantity: 2,
    unit_price: '120.00',
    line_total: '240.00',
    unit_net: '100.00',
    line_net: '200.00',
    stage: stage(value),
    cancel_cause: null,
    can_report_out_of_stock: value === 'in_transit',
  }
}

/** A shipment whose overall stage is the API's (`overall`), whatever its items' are. */
function shipment(stages: ShipmentStage[], overall: ShipmentStage | null): Shipment {
  return {
    id: 1,
    number: '3EHMP66ZQ7',
    paid_at: '2026-12-08T06:30:00.000000Z',
    receipt_due_at: '2026-12-11T06:30:00.000000Z',
    items_count: stages.length,
    has_in_transit_items: stages.includes('in_transit'),
    total: '1200.50',
    stage: overall ? stage(overall) : null,
    shipping: {
      organization_name: 'مؤسسة تجريبية',
      trader_name: 'تاجر تجريبي',
      phone: '+966500000000',
      city: 'الرياض',
      address: 'حي تجريبي',
    },
    items: stages.map((value, index) => item(index + 1, value)),
  }
}

describe('the home orders', () => {
  it("maps a request's state to the design's, keeping the API's label where it has none", () => {
    const states = [
      request({}),
      request({ status: 'replied', payment_deadline_at: '2026-12-10T10:00:00.000000Z' }),
      request({
        status: 'replied',
        status_label: 'ردّ المورد',
        payment_deadline_at: '2026-12-08T10:00:00.000000Z',
      }),
      request({ status: 'replied', status_label: 'ردّ المورد' }),
      request({ status: 'expired' }),
      request({ status: 'cancelled' }),
    ].map((entry) => fromRequest(entry, NOW))

    expect(states.map(({ status }) => status)).toEqual([
      'awaitingResponse',
      'awaitingPayment',
      null,
      null,
      'cancelled',
      'cancelled',
    ])
    expect(states[2]?.statusLabel).toBe('ردّ المورد')
    expect(states.every((row) => !row.cancellable)).toBe(true)
  })

  it("waits for payment by the API's `awaiting_payment`, not the deadline (025 §15)", () => {
    const replied = (awaiting_payment: boolean, payment_deadline_at: string) =>
      fromRequest(
        request({
          status: 'replied',
          status_label: 'ردّ المورد',
          awaiting_payment,
          payment_deadline_at,
        }),
        NOW,
      )

    // Called off by the supplier: still `replied`, the deadline still ahead.
    expect(replied(false, '2099-01-01T00:00:00.000000Z')).toMatchObject({
      status: null,
      statusLabel: 'ردّ المورد',
    })
    expect(replied(true, '2099-01-01T00:00:00.000000Z').status).toBe('awaitingPayment')
  })

  it("dates a request by its arrival and totals it at the supplier's price (025 §6)", () => {
    expect(fromRequest(request({}), NOW)).toMatchObject({
      date: '2026-12-09T08:00:00.000000Z',
      total: 450,
    })
    expect(fromRequest(request({ created_at: null }), NOW).date).toBeNull()
  })

  it("reads a listed shipment's state from the stage the API sends (025 §7)", () => {
    const row = (overall: ShipmentStage | null) => fromShipment(shipment(['in_transit'], overall))

    expect(row('in_transit')).toMatchObject({
      status: 'inDeliveryPeriod',
      statusLabel: 'في الطريق',
      date: '2026-12-08T06:30:00.000000Z',
      total: 1200.5,
    })
    // Not derived from the items any more: the list's own stage wins.
    expect(row('received').status).toBe('inReturnPeriod')
    expect(row('refunded').status).toBe('returned')
    expect(row('cancelled').status).toBe('cancelled')
    expect([row('settled').status, row('settled').statusLabel]).toEqual([null, 'مسوّى'])
    expect([row('on_hold').status, row('on_hold').statusLabel]).toEqual([null, 'موقوف'])
    expect([row(null).status, row(null).statusLabel]).toEqual([null, null])
  })

  it("details a shipment's items with their part, the supplier's line price and their stage", () => {
    const details = shipmentDetails(shipment(['received', 'cancelled'], 'received'))

    expect(details.status).toBe('inReturnPeriod')
    expect(details.total).toBe(1200.5)
    expect(details.items).toEqual([
      {
        id: 1,
        name: 'قطعة 1',
        partNumber: 'P-1',
        type: 'original',
        brand: 'تويوتا',
        brandLogo: null,
        origin: 'اليابان',
        quantity: 2,
        // `line_total` (before VAT), not the net after the commission.
        price: 240,
        statusLabel: null,
      },
      expect.objectContaining({ id: 2, statusLabel: 'ملغى' }),
    ])
    expect(details.customer?.address).toBe('حي تجريبي، الرياض')
  })

  it("joins the shipping address with the UI language's comma", () => {
    const read = shipment(['received'], 'received')
    const english = {
      ...read,
      shipping: { ...read.shipping, address: 'Test district', city: 'Riyadh' },
    }

    i18n.global.locale.value = 'en'
    try {
      expect(shipmentDetails(english).customer?.address).toBe('Test district, Riyadh')
    } finally {
      i18n.global.locale.value = 'ar'
    }
    expect(shipmentDetails(read, 'ur').customer?.address).toBe('حي تجريبي، الرياض')
  })

  it("details a request's items with their part and the supplier's line price", () => {
    const read: AvailabilityRequest = {
      ...request({}),
      items: [
        {
          id: 21,
          part: part(12, { type: null, type_label: null, brand: null, origin: null }),
          quantity: 2,
          unit_price: '225.00',
          line_total: '450.00',
          status: 'awaiting',
          status_label: 'بانتظار الرد',
        },
        {
          id: 22,
          part: part(13, { brand_logo: 'https://cdn.test/toyota.png' }),
          quantity: 1,
          unit_price: '80.00',
          line_total: '80.00',
          status: 'unavailable',
          status_label: 'غير متوفرة',
        },
      ],
    }
    const details = requestDetails(read, NOW)

    expect(details).toMatchObject({ total: 450, canReply: true, customer: null })
    expect(details.items).toEqual([
      {
        id: 21,
        name: 'قطعة 12',
        partNumber: 'P-12',
        type: null,
        brand: null,
        brandLogo: null,
        origin: null,
        quantity: 2,
        price: 450,
        statusLabel: null,
      },
      expect.objectContaining({
        brandLogo: 'https://cdn.test/toyota.png',
        price: 80,
        statusLabel: 'غير متوفرة',
      }),
    ])
  })

  it('is no longer awaiting payment once none of its parts can be paid for (025 §15)', () => {
    const line = (status: AvailabilityRequest['items'][number]['status']) => ({
      id: 31,
      part: part(12),
      quantity: 1,
      unit_price: '182.00',
      line_total: '182.00',
      status,
      status_label: status === 'lapsed' ? 'سقط التأكيد' : 'متوفرة',
    })
    const replied = request({
      status: 'replied',
      status_label: 'ردّ المورد',
      can_reply: false,
      payment_deadline_at: '2099-01-01T00:00:00.000000Z',
    })

    expect(requestDetails({ ...replied, items: [line('available')] }, NOW).status).toBe(
      'awaitingPayment',
    )
    // The supplier called it off: its parts lapsed, the deadline still ahead.
    expect(requestDetails({ ...replied, items: [line('lapsed')] }, NOW)).toMatchObject({
      status: null,
      statusLabel: 'ردّ المورد',
    })
  })

  it('shows a paid order once, and sorts the rows across both lists', () => {
    const row = (key: string, number: string, date: string, total: number): SupplierOrder => ({
      key,
      source: key.startsWith('request') ? 'request' : 'shipment',
      id: 1,
      number,
      date,
      total,
      status: null,
      statusLabel: null,
      cancellable: false,
    })
    const requests = [
      row('request-1', 'AAA', '2026-12-08T09:00:00Z', 100),
      row('request-2', 'BBB', '2026-12-06T09:00:00Z', 300),
    ]
    const shipments = [
      row('shipment-1', 'AAA', '2026-12-08T10:00:00Z', 100),
      row('shipment-2', 'CCC', '2026-12-07T09:00:00Z', 50),
    ]

    expect(mergeOrders(requests, shipments, null).map(({ key }) => key)).toEqual([
      'shipment-1',
      'shipment-2',
      'request-2',
    ])
    expect(mergeOrders(requests, shipments, 'oldest').map(({ key }) => key)).toEqual([
      'request-2',
      'shipment-2',
      'shipment-1',
    ])
    expect(mergeOrders(requests, shipments, 'highest').map(({ key }) => key)).toEqual([
      'request-2',
      'shipment-1',
      'shipment-2',
    ])
  })

  it('reads page N of a list, and not past its end once known', async () => {
    const fetchPage = vi.fn<(page: number) => Promise<{ page: number }>>(async (page) => ({ page }))
    const meta: PageMeta = { current_page: 1, last_page: 3, total: 45 }

    expect(await readPage(fetchPage, 1, null)).toEqual({ page: 1 })
    expect(await readPage(fetchPage, 3, meta)).toEqual({ page: 3 })
    expect(await readPage(fetchPage, 4, meta)).toBeNull()
    expect(fetchPage.mock.calls.map(([page]) => page)).toEqual([1, 3])
  })
})
