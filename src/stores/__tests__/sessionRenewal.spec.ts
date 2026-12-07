import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { api, ApiError } from '@/services/api/client'
import { readStoredToken, TOKEN_STORAGE_KEY, useAuthStore } from '@/stores/auth'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

/** An unsigned JWT signed in `signedInAgo` ago that expires in `expiresIn` (negative: expired). */
function jwt(name: string, signedInAgo: number, expiresIn: number): string {
  const now = Date.now()
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const claims = {
    sub: 7,
    name,
    iat: Math.floor((now - signedInAgo) / 1000),
    exp: Math.floor((now + expiresIn) / 1000),
  }
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`
}

const expired = jwt('expired', 2 * 60 * MINUTE, -60 * MINUTE)
const valid = jwt('valid', 10 * MINUTE, 50 * MINUTE)
const renewed = jwt('renewed', 2 * 60 * MINUTE, 60 * MINUTE)

function bearer(request: RecordedRequest): string | null {
  return request.headers.get('Authorization')?.replace('Bearer ', '') ?? null
}

/** The app's wiring (src/nuxt/plugins/api.ts) against a fake server. */
function useSession(stored: string, answer: (request: RecordedRequest) => FakeReply) {
  localStorage.setItem(TOKEN_STORAGE_KEY, stored)
  const auth = useAuthStore()
  const onUnauthorized = vi.fn<() => void>()
  const onAccountStatus = vi.fn<(status: string, reason: string | null) => void>()
  const { requests } = useFakeApi(answer, {
    getToken: () => readStoredToken(),
    renewToken: (stale) => auth.renew(stale),
    onUnauthorized,
    onAccountStatus,
  })
  return { auth, requests, onUnauthorized, onAccountStatus }
}

function refreshTo(token: string): FakeReply {
  return { data: { token, user: { id: 7, status: 'approved', can_use_platform: true } } }
}

describe('session renewal', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('keeps an expired token as the session for two weeks from the sign-in', () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, expired)
    expect(readStoredToken()).toBe(expired)

    const overTwoWeeks = jwt('old', 15 * DAY, -60 * MINUTE)
    localStorage.setItem(TOKEN_STORAGE_KEY, overTwoWeeks)
    expect(readStoredToken()).toBeNull()
  })

  it('renews an expired token before the request and keeps the new one', async () => {
    const { requests, auth } = useSession(expired, (request) =>
      request.path === 'auth/refresh' ? refreshTo(renewed) : { data: { items: [] } },
    )

    await expect(api('cart')).resolves.toEqual({ items: [] })

    expect(requests.map((request) => [request.path, bearer(request)])).toEqual([
      ['auth/refresh', expired],
      ['cart', renewed],
    ])
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(renewed)
    expect(auth.token).toBe(renewed)
  })

  it('renews once after a 401 and sends the request again', async () => {
    const { requests, onUnauthorized } = useSession(valid, (request) => {
      if (request.path === 'auth/refresh') {
        return refreshTo(renewed)
      }
      return bearer(request) === renewed ? { data: { ok: true } } : { status: 401 }
    })

    await expect(api('wallet')).resolves.toEqual({ ok: true })

    expect(requests.map((request) => request.path)).toEqual(['wallet', 'auth/refresh', 'wallet'])
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('runs one renewal for the calls that need it at the same time', async () => {
    const { requests } = useSession(expired, (request) =>
      request.path === 'auth/refresh' ? refreshTo(renewed) : { data: {} },
    )

    await Promise.all([api('cart'), api('wallet'), api('traders/me')])

    expect(requests.filter((request) => request.path === 'auth/refresh')).toHaveLength(1)
    expect(requests.filter((request) => request.path !== 'auth/refresh').map(bearer)).toEqual([
      renewed,
      renewed,
      renewed,
    ])
  })

  it('takes the token another tab already renewed instead of renewing it again', async () => {
    const { requests, auth } = useSession(valid, (request) =>
      bearer(request) === renewed ? { data: {} } : { status: 401 },
    )
    // Another tab renewed `valid` (now revoked) while this request was on its way.
    localStorage.setItem(TOKEN_STORAGE_KEY, renewed)
    await expect(auth.renew(valid)).resolves.toBe(renewed)

    expect(requests).toHaveLength(0)
  })

  it('ends the session when the renewal is refused (two weeks gone, revoked)', async () => {
    const { requests, onUnauthorized } = useSession(expired, () => ({ status: 401 }))

    const error = (await api('cart').catch((caught) => caught)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
    expect(requests.map((request) => request.path)).toEqual(['auth/refresh'])
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('ends the session when the renewed token is refused too', async () => {
    const { requests, onUnauthorized } = useSession(valid, (request) =>
      request.path === 'auth/refresh' ? refreshTo(renewed) : { status: 401 },
    )

    await api('cart').catch(() => undefined)

    expect(requests.map((request) => request.path)).toEqual(['cart', 'auth/refresh', 'cart'])
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('reports a suspended account the renewal finds, without ending it as expired', async () => {
    const { onUnauthorized, onAccountStatus } = useSession(expired, () => ({
      status: 403,
      message: 'تم إيقاف حسابك.',
      data: { status: 'suspended', status_reason: 'مخالفة' },
    }))

    await api('cart').catch(() => undefined)

    expect(onAccountStatus).toHaveBeenCalledWith('suspended', 'مخالفة')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('keeps the session when the renewal cannot reach the server', async () => {
    const { auth, onUnauthorized } = useSession(expired, () => {
      throw new TypeError('Failed to fetch')
    })
    auth.restore()

    const error = (await api('cart').catch((caught) => caught)) as ApiError

    expect(error.status).toBe(0)
    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(expired)
  })

  it('signs out with the stored token as is, without renewing it', async () => {
    const { requests, auth } = useSession(expired, () => ({ data: [] }))

    await auth.signOut()

    expect(requests.map((request) => [request.path, bearer(request)])).toEqual([
      ['auth/sign-out', expired],
    ])
  })
})
