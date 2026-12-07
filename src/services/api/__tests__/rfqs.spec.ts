import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { ApiError } from '@/services/api/client'
import { acceptOffer, sendRfq, toQuoteRequest, type Rfq } from '@/services/api/rfqs'

function rfq(overrides: Partial<Rfq> = {}): Rfq {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'quoting_closed',
    status_label: 'بانتظار القبول',
    response_deadline_at: '2026-11-23T09:00:00Z',
    valid_until: '2026-11-25T09:00:00Z',
    created_at: '2026-11-22T09:00:00Z',
    cancelled_at: null,
    closed_at: null,
    order_reference: null,
    can_accept: true,
    can_cancel: true,
    items: [{ part_id: 12, part_number: '81110-06A40', part_name: 'فانوس كامري', quantity: 3 }],
    offers: [
      {
        label: 'المورد 2',
        label_position: 2,
        accepted: false,
        version: 4,
        subtotal_halalas: 158416,
        vat_halalas: 23764,
        total_halalas: 182180,
        quoted_at: '2026-11-22T11:30:00Z',
        lines: [],
      },
    ],
    ...overrides,
  }
}

describe('quotation requests API', () => {
  it('shows halalas as SAR and keeps the offer version to accept it with', () => {
    const request = toQuoteRequest(rfq(), (value) => `date:${value}`)

    expect(request).toMatchObject({
      id: 'K7M2Q9XH4P',
      status: 'quoting_closed',
      statusLabel: 'بانتظار القبول',
      respondBy: 'date:2026-11-23T09:00:00Z',
      canAccept: true,
      items: [{ id: '12', name: 'فانوس كامري', partNumber: '81110-06A40', quantity: 3 }],
      offers: [{ id: 2, supplier: 'المورد 2', price: 1821.8, version: 4, accepted: false }],
    })
  })

  it('accepts an offer by its position, sending the version the trader saw', async () => {
    const { requests } = useFakeApi(() => ({
      data: { order_reference: 'XKC9B2JR3E', rfq: rfq({ status: 'accepted' }) },
    }))

    const result = await acceptOffer('K7M2Q9XH4P', 2, 4)

    expect(result.order_reference).toBe('XKC9B2JR3E')
    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: 'rfqs/K7M2Q9XH4P/offers/2/accept',
      body: { version: 4 },
    })
  })

  it('reports a changed offer as `409 offer_changed`, without retrying', async () => {
    const { requests } = useFakeApi(() => ({
      status: 409,
      message: 'عدّل المورد عرضه بعد أن اطلعت عليه.',
      data: { code: 'offer_changed' },
    }))

    const error = (await acceptOffer('K7M2Q9XH4P', 2, 3).catch((e) => e)) as ApiError

    expect(error).toMatchObject({ status: 409, code: 'offer_changed' })
    expect(requests).toHaveLength(1)
  })

  it('sends the parts as `items` and reads the blocking parts of a refusal', async () => {
    const blocking = [{ id: 12, number: '81110-06A40', name: 'فانوس كامري' }]
    const { requests } = useFakeApi(() => ({
      status: 422,
      message: 'لا يوجد مورد يقدّم كل القطع المطلوبة.',
      data: { code: 'no_eligible_suppliers', blocking_parts: blocking, no_single_supplier: false },
    }))

    const error = (await sendRfq([{ part_id: 12, quantity: 3 }]).catch((e) => e)) as ApiError

    expect(requests[0]?.body).toEqual({ items: [{ part_id: 12, quantity: 3 }] })
    expect(error.code).toBe('no_eligible_suppliers')
    expect(error.field('blocking_parts')).toEqual(blocking)
  })
})
