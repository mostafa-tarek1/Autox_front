import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { findOffer, rememberOffers } from '@/components/dashboard/products/supplierProducts'
import type { SupplierOffer } from '@/services/api/supplier/products'

function offer(id: number, number: string): SupplierOffer {
  return {
    id,
    part: {
      id: id + 100,
      number,
      name: 'فلتر زيت',
      type: 'aftermarket',
      type_label: 'تجاري',
      brand: 'كيا',
      origin: 'كوريا',
      status: 'active',
      status_label: 'نشطة',
    },
    price: '85.50',
    commission: '4.28',
    net: '81.22',
    trader_price: { before_vat: '85.50', vat: '12.83', total: '98.33' },
    quantity: null,
    reserved_quantity: 2,
    is_active: false,
    discount: {
      price: '70.00',
      starts_on: '2026-12-01',
      ends_on: '2026-12-15',
      status: 'stopped',
      status_label: 'متوقف',
      stopped_by_admin: false,
      stop_reason: null,
    },
    alternatives_count: 0,
    shown_to_traders: false,
    updated_at: '2026-12-08T10:00:00.000000Z',
  }
}

describe('the offers the products screens read', () => {
  it('turns an API offer into the row the screens show', () => {
    expect(rememberOffers([offer(501, 'OF-501')])[0]).toEqual({
      id: 501,
      partId: 601,
      partNumber: 'OF-501',
      name: 'فلتر زيت',
      type: 'aftermarket',
      typeLabel: 'تجاري',
      brand: 'كيا',
      origin: 'كوريا',
      price: 85.5,
      priceText: '85.50',
      quantity: null,
      reservedQuantity: 2,
      available: false,
      discount: {
        price: 70,
        startsOn: '2026-12-01',
        endsOn: '2026-12-15',
        status: 'stopped',
        statusLabel: 'متوقف',
        stoppedByAdmin: false,
        stopReason: null,
      },
    })
  })

  it('finds an offer the list read without asking again', async () => {
    const { requests } = useFakeApi(() => ({ status: 500 }), {
      supplier: { getToken: () => 'supplier-token' },
    })
    rememberOffers([offer(502, 'OF-502')])

    expect((await findOffer(502))?.partNumber).toBe('OF-502')
    expect(requests).toEqual([])
  })

  it('searches its part number for an offer it has not read (a reload)', async () => {
    const { requests } = useFakeApi(
      () => ({
        data: {
          offers: [offer(504, 'OF-5030'), offer(503, 'OF-503')],
          meta: { current_page: 1, last_page: 1, total: 2 },
        },
      }),
      { supplier: { getToken: () => 'supplier-token' } },
    )

    expect((await findOffer(503, 'OF-503'))?.partNumber).toBe('OF-503')
    expect(await findOffer(599)).toBeNull()
    expect(requests.map((request) => request.path)).toEqual([
      'supplier/offers?search=OF-503&page=1',
    ])
  })
})
