import { describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { api, ApiError } from '@/services/api/client'
import { supplierApi } from '@/services/api/supplier/client'

describe("the supplier's session", () => {
  it("sends the supplier's token to supplier routes and the trader's to the others", async () => {
    const { requests } = useFakeApi(() => ({ data: {} }), {
      supplier: { getToken: () => 'supplier-token' },
    })

    await supplierApi('me')
    await api('traders/me')

    expect(requests.map((request) => [request.path, request.headers.get('Authorization')])).toEqual([
      ['supplier/me', 'Bearer supplier-token'],
      ['traders/me', 'Bearer test-token'],
    ])
  })

  it('ends only the supplier session on a 401, and reports a suspension', async () => {
    const supplierEnded = vi.fn<() => void>()
    const traderEnded = vi.fn<() => void>()
    const onSuspended = vi.fn<(reason: string | null) => void>()
    useFakeApi(
      (request) =>
        request.path === 'supplier/me'
          ? { status: 401, message: 'Unauthenticated.' }
          : { status: 403, message: 'موقوف', data: { status: 'suspended', status_reason: 'سبب' } },
      {
        onUnauthorized: traderEnded,
        supplier: { getToken: () => 'supplier-token', onUnauthorized: supplierEnded, onSuspended },
      },
    )

    await expect(supplierApi('me')).rejects.toBeInstanceOf(ApiError)
    await expect(supplierApi('offers')).rejects.toMatchObject({ status: 403 })

    expect(supplierEnded).toHaveBeenCalledTimes(1)
    expect(traderEnded).not.toHaveBeenCalled()
    expect(onSuspended).toHaveBeenCalledWith('سبب')
  })

  it('sends no token without a supplier session', async () => {
    const { requests } = useFakeApi(() => ({ data: {} }))

    await supplierApi('terms')

    expect(requests[0]?.headers.get('Authorization')).toBeNull()
  })
})
