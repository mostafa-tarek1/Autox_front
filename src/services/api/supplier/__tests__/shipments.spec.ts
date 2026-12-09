import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { ApiError } from '@/services/api/client'
import { reportOutOfStock } from '@/services/api/supplier/shipments'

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
