import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  fetchSupplierRfqs,
  halalasToRiyals,
  riyalsToHalalas,
  sendSupplierOffer,
  supplierQuoteStatus,
  toSupplierQuote,
  withdrawSupplierOffer,
  type SupplierRfq,
} from '@/services/api/supplier/rfqs'

const supplierSession = { supplier: { getToken: () => 'supplier-token' } }

function rfq(overrides: Partial<SupplierRfq> = {}): SupplierRfq {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'replied',
    status_label: 'تم الرد',
    withdrawn: false,
    items_count: 1,
    response_deadline_at: '2026-11-23T09:00:00.000000Z',
    valid_until: '2026-11-25T09:00:00.000000Z',
    quoted_at: '2026-11-22T11:30:00.000000Z',
    can_quote: true,
    can_withdraw: true,
    items: [{ rfq_item_id: 71, part_number: '81110-06A40', part_name: 'فانوس كامري', quantity: 3 }],
    offer: {
      version: 2,
      quoted_at: '2026-11-22T11:30:00.000000Z',
      lines: [
        {
          rfq_item_id: 71,
          quantity: 3,
          unit_price_halalas: 43217,
          unit_vat_halalas: 6483,
          unit_total_halalas: 49700,
          unit_commission_halalas: 2161,
          unit_net_halalas: 41056,
        },
      ],
      subtotal_halalas: 129651,
      vat_halalas: 19449,
      total_halalas: 149100,
      commission_halalas: 6483,
      net_halalas: 123168,
      commission_bps: 500,
    },
    ...overrides,
  }
}

describe("the supplier's quotation requests API", () => {
  it("lists with the supplier's token, sending the state only when one is asked for", async () => {
    const { requests } = useFakeApi(
      () => ({ data: { rfqs: [], meta: { current_page: 1, last_page: 1, total: 0 } } }),
      supplierSession,
    )

    await fetchSupplierRfqs(2)
    await fetchSupplierRfqs(1, 'won')

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/rfqs?page=2',
      'supplier/rfqs?status=won&page=1',
    ])
    expect(requests[0]!.headers.get('Authorization')).toBe('Bearer supplier-token')
  })

  it('sends one unit price per part, and withdraws with no body', async () => {
    const { requests } = useFakeApi(() => ({ data: rfq() }), supplierSession)

    await sendSupplierOffer('K7M2Q9XH4P', [{ rfq_item_id: 71, unit_price_halalas: 43217 }])
    await withdrawSupplierOffer('K7M2Q9XH4P')

    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      [
        'POST',
        'supplier/rfqs/K7M2Q9XH4P/offer',
        { lines: [{ rfq_item_id: 71, unit_price_halalas: 43217 }] },
      ],
      ['POST', 'supplier/rfqs/K7M2Q9XH4P/withdraw', undefined],
    ])
  })

  it("shows the API's states with the design's chips", () => {
    expect(supplierQuoteStatus({ status: 'awaiting_reply', withdrawn: false })).toBe(
      'awaitingOffer',
    )
    expect(supplierQuoteStatus({ status: 'replied', withdrawn: false })).toBe('offerSent')
    expect(supplierQuoteStatus({ status: 'replied', withdrawn: true })).toBe('awaitingOffer')
    expect(supplierQuoteStatus({ status: 'won', withdrawn: false })).toBe('accepted')
    expect(supplierQuoteStatus({ status: 'closed', withdrawn: false })).toBe('closed')
  })

  it('reads the offer before VAT in riyals, and the parts once the request is read', () => {
    const { items: _items, offer: _offer, ...entry } = rfq()

    expect(toSupplierQuote(rfq())).toEqual({
      reference: 'K7M2Q9XH4P',
      status: 'offerSent',
      quotedAt: '2026-11-22T11:30:00.000000Z',
      offeredPrice: 1296.51,
      hasOffer: true,
      canQuote: true,
      canWithdraw: true,
      items: [{ id: 71, name: 'فانوس كامري', partNumber: '81110-06A40', quantity: 3 }],
    })
    expect(toSupplierQuote(entry)).toMatchObject({ offeredPrice: null, items: null })
    expect(toSupplierQuote(rfq({ withdrawn: true }))).toMatchObject({
      status: 'awaitingOffer',
      offeredPrice: null,
      hasOffer: false,
    })
  })

  it('converts the typed price to halalas and back without rounding', () => {
    expect(riyalsToHalalas('1296.51')).toBe(129651)
    expect(riyalsToHalalas('0.1')).toBe(10)
    expect(riyalsToHalalas('1500')).toBe(150000)
    expect(riyalsToHalalas('0')).toBeNull()
    expect(riyalsToHalalas('1.234')).toBeNull()
    expect(riyalsToHalalas('')).toBeNull()
    expect(halalasToRiyals(129651)).toBe('1296.51')
    expect(halalasToRiyals(150000)).toBe('1500')
  })
})
