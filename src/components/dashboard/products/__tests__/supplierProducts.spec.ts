import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { findOffer } from '@/components/dashboard/products/supplierProducts'
import { ApiError } from '@/services/api/client'
import type { SupplierOffer } from '@/services/api/supplier/products'

const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }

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

describe('the offer the edit page opens', () => {
  it('reads it by its id and turns it into the row the screens show', async () => {
    const { requests } = useFakeApi(() => ({ data: offer(501, 'OF-501') }), SUPPLIER)

    expect(await findOffer(501)).toEqual({
      id: 501,
      partId: 601,
      partNumber: 'OF-501',
      name: 'فلتر زيت',
      type: 'aftermarket',
      typeLabel: 'تجاري',
      brand: 'كيا',
      origin: 'كوريا',
      partStatus: 'active',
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
    expect(requests.map((request) => [request.path, request.headers.get('Authorization')])).toEqual(
      [['supplier/offers/501', 'Bearer supplier-token']],
    )
  })

  it("is missing when the API does not find it (another supplier's, or deleted)", async () => {
    useFakeApi(() => ({ status: 404, message: 'غير موجود.' }), SUPPLIER)

    expect(await findOffer(599)).toBeNull()
  })

  it('lets any other failure through, for the page to offer a retry', async () => {
    useFakeApi(() => ({ status: 500, message: 'خطأ في الخادم.' }), SUPPLIER)

    await expect(findOffer(502)).rejects.toBeInstanceOf(ApiError)
  })
})
