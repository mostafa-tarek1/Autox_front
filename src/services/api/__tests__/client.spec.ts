import { describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { api, apiEnvelope, ApiError, configureApi } from '@/services/api/client'

describe('API client', () => {
  it('calls /web/v1 with the token and the UI language, and returns `data`', async () => {
    const { requests } = useFakeApi(() => ({ data: { balance: '73.45' } }), {
      getLocale: () => 'ur',
    })

    await expect(api('wallet')).resolves.toEqual({ balance: '73.45' })

    const [request] = requests
    expect(request?.url.pathname).toBe('/partsx-dashboard/web/v1/wallet')
    expect(request?.headers.get('Authorization')).toBe('Bearer test-token')
    expect(request?.headers.get('Accept-Language')).toBe('ur')
    expect(request?.headers.get('Accept')).toBe('application/json')
  })

  it('sends no Authorization header when signed out', async () => {
    const { requests } = useFakeApi(() => ({ data: {} }), { getToken: () => null })

    await api('auth/sign-in', { method: 'POST', body: { phone: '501234567' } })

    expect(requests[0]?.headers.has('Authorization')).toBe(false)
    expect(requests[0]?.body).toEqual({ phone: '501234567' })
  })

  it('sends arrays as repeated `key[]`, the way Laravel reads them', async () => {
    const { requests } = useFakeApi(() => ({ data: {} }))

    await api('orders/7KQ2M9XH4P/payment-options', { query: { 'items[]': [21, 22] } })

    expect(requests[0]?.url.searchParams.getAll('items[]')).toEqual(['21', '22'])
  })

  it('keeps the message for the calls that show it', async () => {
    useFakeApi(() => ({ status: 201, message: 'تم رفع الإيصال وهو قيد المراجعة.', data: {} }))

    const reply = await apiEnvelope('payments/6HT3Q8WKDN/receipts', { method: 'POST' })

    expect(reply.message).toBe('تم رفع الإيصال وهو قيد المراجعة.')
  })

  it('turns a business error into an ApiError with its code and extra fields', async () => {
    useFakeApi(() => ({
      status: 422,
      message: 'بعض البنود لم يعد دفعها ممكنًا.',
      data: { code: 'items_not_payable', item_ids: [22] },
    }))

    const error = (await api('orders/7KQ2M9XH4P/payments', { method: 'POST' }).catch(
      (e) => e,
    )) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, code: 'items_not_payable' })
    expect(error.message).toBe('بعض البنود لم يعد دفعها ممكنًا.')
    expect((error as ApiError).field('item_ids')).toEqual([22])
  })

  it('reads 422 validation errors by field', async () => {
    useFakeApi(() => ({
      status: 422,
      message: 'حقل الملف مطلوب.',
      data: [{ file: ['حقل الملف مطلوب.'] }],
    }))

    const error = (await api('payments/6HT3Q8WKDN/receipts', { method: 'POST' }).catch(
      (e) => e,
    )) as ApiError

    expect(error.code).toBeNull()
    expect(error.fieldErrors).toEqual({ file: ['حقل الملف مطلوب.'] })
  })

  it('reports an expired session (401) and a trader who lost approval (403)', async () => {
    const onUnauthorized = vi.fn<() => void>()
    const onAccountStatus = vi.fn<(status: string, reason: string | null) => void>()
    const replies = [
      { status: 401, message: 'Unauthenticated.' },
      {
        status: 403,
        message: 'حسابك غير معتمد بعد…',
        data: { status: 'under_review', status_reason: null },
      },
    ]
    useFakeApi(() => replies.shift() ?? {}, { onUnauthorized, onAccountStatus })

    await api('cart').catch(() => undefined)
    await api('cart').catch(() => undefined)

    expect(onUnauthorized).toHaveBeenCalledOnce()
    expect(onAccountStatus).toHaveBeenCalledWith('under_review', null)
  })

  it('does not treat a signed-out 401/403 as an expired session', async () => {
    const onUnauthorized = vi.fn<() => void>()
    const onAccountStatus = vi.fn<(status: string, reason: string | null) => void>()
    const replies = [
      { status: 401 },
      { status: 403, data: { status: 'suspended', status_reason: 'مخالفة' } },
    ]
    useFakeApi(() => replies.shift() ?? {}, {
      getToken: () => null,
      onUnauthorized,
      onAccountStatus,
    })

    await api('auth/verify', { method: 'POST' }).catch(() => undefined)
    const suspended = (await api('auth/sign-in', { method: 'POST' }).catch((e) => e)) as ApiError

    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(onAccountStatus).not.toHaveBeenCalled()
    expect(suspended.field('status_reason')).toBe('مخالفة')
  })

  it('gives status 0 when the server cannot be reached', async () => {
    configureApi({
      baseURL: 'http://test.local',
      getToken: () => null,
      getLocale: () => 'ar',
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    })

    const error = (await api('cart').catch((e) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
  })
})
