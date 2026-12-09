import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { ApiError } from '@/services/api/client'
import { fetchAvailabilityRequests } from '@/services/api/supplier/availability'
import { fetchSupplierStats } from '@/services/api/supplier/home'
import { fetchShipments, reportOutOfStock } from '@/services/api/supplier/shipments'

const emptyPage = { current_page: 1, last_page: 1, total: 0 }

describe('supplier order lists (025 §6–7)', () => {
  it('sends the search without «#», up to 50 characters, and the sort; nothing unset', async () => {
    const { requests } = useFakeApi(
      () => ({ data: { requests: [], shipments: [], meta: emptyPage } }),
      { supplier: { getToken: () => 'supplier-token' } },
    )

    await fetchAvailabilityRequests(2, { search: ' #3ehm ', sort: 'oldest', status: 'replied' })
    await fetchShipments(1, { search: 'X'.repeat(60), sort: 'highest' })
    await fetchShipments(1, { search: '  ', sort: null })
    await fetchAvailabilityRequests()

    expect(requests.map((sent) => sent.path)).toEqual([
      'supplier/availability-requests?page=2&search=3ehm&sort=oldest&status=replied',
      `supplier/shipments?page=1&search=${'X'.repeat(50)}&sort=highest`,
      'supplier/shipments?page=1',
      'supplier/availability-requests?page=1',
    ])
  })

  it("reads the home's figures from the stats (025 §5)", async () => {
    const { requests } = useFakeApi(
      () => ({ data: { orders_count: 14, total_sales: '12500.00' } }),
      { supplier: { getToken: () => 'supplier-token' } },
    )

    expect(await fetchSupplierStats()).toEqual({ orders_count: 14, total_sales: '12500.00' })
    expect(requests[0]?.path).toBe('supplier/stats')
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer supplier-token')
  })
})

describe('supplier shipments', () => {
  it("reports an item out of stock with the supplier's token, and reads the refusal's code", async () => {
    const { requests } = useFakeApi(
      () => ({
        status: 422,
        message: 'انتهت مدة الاستلام لهذا الصنف.',
        data: { code: 'receipt_period_over' },
      }),
      { supplier: { getToken: () => 'supplier-token' } },
    )

    const refusal = await reportOutOfStock(1, 2).catch((error: unknown) => error)

    expect(requests.map((sent) => [sent.method, sent.path])).toEqual([
      ['POST', 'supplier/shipments/1/items/2/out-of-stock'],
    ])
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(refusal).toBeInstanceOf(ApiError)
    expect((refusal as ApiError).code).toBe('receipt_period_over')
    expect((refusal as ApiError).message).toBe('انتهت مدة الاستلام لهذا الصنف.')
  })
})
