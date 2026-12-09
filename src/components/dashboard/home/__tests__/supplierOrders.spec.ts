import { describe, expect, it, vi } from 'vitest'

import {
  fromRequest,
  fromShipment,
  readPage,
  shipmentDetails,
  visibleOrders,
  type SupplierOrder,
} from '@/components/dashboard/home/supplierOrders'
import type { AvailabilityRequestSummary } from '@/services/api/supplier/availability'
import {
  shipmentStage,
  type Shipment,
  type ShipmentItem,
  type ShipmentStage,
} from '@/services/api/supplier/shipments'
import type { PageMeta } from '@/services/api/types'

const NOW = new Date('2026-12-09T12:00:00Z')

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

function item(id: number, stage: ShipmentStage): ShipmentItem {
  return {
    id,
    part: { number: `P-${id}`, name: `قطعة ${id}` },
    quantity: 1,
    unit_net: '100.00',
    line_net: '100.00',
    stage: { value: stage, label: LABELS[stage] },
    cancel_cause: null,
    can_report_out_of_stock: stage === 'in_transit',
  }
}

function shipment(stages: ShipmentStage[]): Shipment {
  return {
    id: 1,
    number: '3EHMP66ZQ7',
    paid_at: '2026-12-08T06:30:00.000000Z',
    receipt_due_at: '2026-12-11T06:30:00.000000Z',
    items_count: stages.length,
    has_in_transit_items: stages.includes('in_transit'),
    shipping: {
      organization_name: 'مؤسسة تجريبية',
      trader_name: 'تاجر تجريبي',
      phone: '+966500000000',
      city: 'الرياض',
      address: 'حي تجريبي',
    },
    items: stages.map((stage, index) => item(index + 1, stage)),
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
    expect(states.every((row) => row.date === null && row.total === null && !row.cancellable)).toBe(
      true,
    )
  })

  it('reads a listed shipment as in its receipt period only when an item is in transit', () => {
    expect(fromShipment(shipment(['in_transit', 'received'])).status).toBe('inDeliveryPeriod')
    expect(fromShipment(shipment(['received'])).status).toBeNull()
    expect(fromShipment(shipment(['received'])).date).toBe('2026-12-08T06:30:00.000000Z')
  })

  it("takes the earliest live item's stage for the whole shipment (spec 023 §3)", () => {
    const stageOf = (stages: ShipmentStage[]) => shipmentStage(shipment(stages).items)?.value

    expect(stageOf(['settled', 'received', 'cancelled'])).toBe('received')
    expect(stageOf(['in_transit', 'on_hold'])).toBe('on_hold')
    expect(stageOf(['cancelled', 'refunded'])).toBe('refunded')
    expect(stageOf(['cancelled'])).toBe('cancelled')

    expect(shipmentDetails(shipment(['received', 'settled'])).status).toBe('inReturnPeriod')
    expect(shipmentDetails(shipment(['refunded'])).status).toBe('returned')
    const settled = shipmentDetails(shipment(['settled']))
    expect([settled.status, settled.statusLabel]).toEqual([null, 'مسوّى'])
  })

  it('reads «الأقدم» from the last page back, and nothing past the end', async () => {
    const fetchPage = vi.fn<(page: number) => Promise<{ page: number; meta: PageMeta }>>(
      async (page) => ({ page, meta: { current_page: page, last_page: 3, total: 45 } }),
    )

    expect((await readPage(fetchPage, 1, null, true))?.page).toBe(3)
    expect(fetchPage.mock.calls.map(([page]) => page)).toEqual([1, 3])

    const meta = { current_page: 1, last_page: 3, total: 45 }
    expect((await readPage(fetchPage, 3, meta, true))?.page).toBe(1)
    expect(await readPage(fetchPage, 4, meta, true)).toBeNull()
    expect(await readPage(fetchPage, 4, meta, false)).toBeNull()
    expect((await readPage(fetchPage, 2, meta, false))?.page).toBe(2)
  })

  it('searches the page by order number, with or without «#»', () => {
    const rows: SupplierOrder[] = [
      fromRequest(request({ number: '7KQ2M9XH4P' }), NOW),
      fromShipment(shipment(['in_transit'])),
    ]

    expect(visibleOrders(rows, '#3ehm', null).map((row) => row.number)).toEqual(['3EHMP66ZQ7'])
    expect(visibleOrders(rows, '', 'highest')).toEqual(rows)
  })
})
