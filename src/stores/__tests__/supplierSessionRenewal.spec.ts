import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { createAppRouter } from '@/router'
import { supplierSessionHooks } from '@/router/supplierSession'
import { ApiError } from '@/services/api/client'
import { supplierApi } from '@/services/api/supplier/client'
import {
  readStoredSupplierToken,
  SUPPLIER_RENEWAL_LOCK,
  SUPPLIER_TOKEN_STORAGE_KEY,
  useSupplierSessionStore,
} from '@/stores/supplierSession'

const MINUTE = 60 * 1000

/** An unsigned JWT signed in `signedInAgo` ago that expires in `expiresIn` (negative: expired). */
function jwt(name: string, signedInAgo: number, expiresIn: number): string {
  const now = Date.now()
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const claims = {
    sub: 4,
    name,
    iat: Math.floor((now - signedInAgo) / 1000),
    exp: Math.floor((now + expiresIn) / 1000),
  }
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`
}

const expired = jwt('expired', 2 * 60 * MINUTE, -60 * MINUTE)
const valid = jwt('valid', 10 * MINUTE, 50 * MINUTE)
const renewed = jwt('renewed', 2 * 60 * MINUTE, 60 * MINUTE)

const signedInSupplier = {
  id: 4,
  organization_name: 'مؤسسة قطع الغيار',
  contact_name: 'مورد تجريبي',
  phone: '+966500000000',
  email: null,
  commercial_register: '1010000009',
  is_vat_registered: false,
  vat_number: null,
  status: 'active',
  status_label: 'مفعّل',
}

function bearer(request: RecordedRequest): string | null {
  return request.headers.get('Authorization')?.replace('Bearer ', '') ?? null
}

function refreshTo(token: string): FakeReply {
  return { data: { token, supplier: signedInSupplier } }
}

function isRefresh(request: RecordedRequest): boolean {
  return request.path === 'supplier/auth/refresh'
}

/** The app's wiring (src/nuxt/plugins/api.ts) against a fake server, on a dashboard page. */
async function useSession(
  stored: string,
  answer: (request: RecordedRequest) => FakeReply | Promise<FakeReply>,
  at = '/dashboard/quotes',
) {
  localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, stored)
  const router = createAppRouter()
  await router.push(at)
  const session = useSupplierSessionStore()
  session.restore()
  const { requests } = useFakeApi(answer, { supplier: supplierSessionHooks(router, session) })
  return { router, session, requests }
}

/** The page the hooks sent the supplier to; its component loads lazily, slow in a busy run. */
async function landsOn(router: ReturnType<typeof createAppRouter>, name: string): Promise<void> {
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(name), { timeout: 5000 })
}

/** Web Locks as a browser has them: one holder of a name at a time, the others queued. */
function useWebLocks() {
  const requested: string[] = []
  let queue: Promise<unknown> = Promise.resolve()
  const locks = {
    request(name: string, work: () => Promise<unknown>) {
      requested.push(name)
      const run = queue.then(work)
      queue = run.catch(() => undefined)
      return run
    },
  }
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true })
  return { requested }
}

describe('supplier session renewal (spec 025 §1)', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('keeps an expired token as signed in, so the guard lets the supplier through', async () => {
    const { session } = await useSession(expired, () => ({ data: {} }))

    expect(readStoredSupplierToken()).toBe(expired)
    expect(session.isSignedIn).toBe(true)
  })

  it('renews an expired token before the request and keeps the new one', async () => {
    const { requests, session } = await useSession(expired, (request) =>
      isRefresh(request) ? refreshTo(renewed) : { data: { offers: [] } },
    )

    await expect(supplierApi('offers')).resolves.toEqual({ offers: [] })

    expect(requests.map((request) => [request.method, request.path, bearer(request)])).toEqual([
      ['POST', 'supplier/auth/refresh', expired],
      ['GET', 'supplier/offers', renewed],
    ])
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBe(renewed)
    expect(session.token).toBe(renewed)
  })

  it('renews once after a 401 and sends the request again', async () => {
    const { requests, router } = await useSession(valid, (request) => {
      if (isRefresh(request)) {
        return refreshTo(renewed)
      }
      return bearer(request) === renewed ? { data: { ok: true } } : { status: 401 }
    })

    await expect(supplierApi('wallet')).resolves.toEqual({ ok: true })

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/wallet',
      'supplier/auth/refresh',
      'supplier/wallet',
    ])
    expect(router.currentRoute.value.name).toBe('dashboard-quotes')
  })

  it('runs one renewal for the calls that need it at the same time', async () => {
    const { requests } = await useSession(expired, (request) =>
      isRefresh(request) ? refreshTo(renewed) : { data: {} },
    )

    await Promise.all([supplierApi('me'), supplierApi('offers'), supplierApi('wallet')])

    expect(requests.filter(isRefresh)).toHaveLength(1)
    expect(requests.filter((request) => !isRefresh(request)).map(bearer)).toEqual([
      renewed,
      renewed,
      renewed,
    ])
  })

  it('keeps the account read so far when the token is renewed', async () => {
    const { session } = await useSession(expired, (request) =>
      isRefresh(request) ? refreshTo(renewed) : { data: {} },
    )
    session.me = { ...signedInSupplier } as typeof session.me

    await session.renew(expired)

    expect(session.me).not.toBeNull()
  })

  it('takes the token another tab already renewed instead of renewing it again', async () => {
    const { requests, session } = await useSession(valid, () => ({ status: 401 }))
    // Another tab renewed `valid` (now revoked) while this request was on its way.
    localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, renewed)

    await expect(session.renew(valid)).resolves.toBe(renewed)

    expect(requests).toHaveLength(0)
    expect(session.token).toBe(renewed)
  })

  it('renews under a lock across tabs: the tab that waited takes the new token', async () => {
    const { requested } = useWebLocks()
    const { requests, session: first } = await useSession(expired, (request) =>
      isRefresh(request) && bearer(request) === expired ? refreshTo(renewed) : { status: 401 },
    )
    setActivePinia(createPinia())
    const second = useSupplierSessionStore()

    const tokens = await Promise.all([first.renew(expired), second.renew(expired)])

    expect(tokens).toEqual([renewed, renewed])
    expect(requested).toEqual([SUPPLIER_RENEWAL_LOCK, SUPPLIER_RENEWAL_LOCK])
    expect(requests.filter(isRefresh)).toHaveLength(1)
  })

  it('without Web Locks, the tab refused takes the token the other tab stored', async () => {
    let refreshes = 0
    const {
      requests,
      router,
      session: first,
    } = await useSession(expired, async (request) => {
      if (!isRefresh(request)) {
        return { data: {} }
      }
      refreshes += 1
      if (refreshes === 1) {
        return refreshTo(renewed)
      }
      // The second renewal of the same token is refused, after the first tab stored its own.
      await vi.waitFor(() => expect(readStoredSupplierToken()).toBe(renewed), { timeout: 5000 })
      return { status: 401, message: 'Unauthenticated.' }
    })
    setActivePinia(createPinia())
    const second = useSupplierSessionStore()

    const tokens = await Promise.all([first.renew(expired), second.renew(expired)])

    expect(tokens).toEqual([renewed, renewed])
    expect(requests.filter(isRefresh)).toHaveLength(2)
    expect(second.token).toBe(renewed)
    expect(router.currentRoute.value.name).toBe('dashboard-quotes')
  })

  it('ends the session when the renewal is refused, and asks to sign in again', async () => {
    const { requests, router, session } = await useSession(expired, () => ({
      status: 401,
      message: 'Unauthenticated.',
    }))

    const error = (await supplierApi('offers').catch((caught: unknown) => caught)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
    expect(requests.map((request) => request.path)).toEqual(['supplier/auth/refresh'])
    await landsOn(router, 'supplier-login')
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard/quotes')
    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('shows the suspended screen when the renewal says the account is suspended', async () => {
    const { router } = await useSession(expired, () => ({
      status: 403,
      message: 'حسابك موقوف. تواصل مع Parts X.',
      data: { status: 'suspended', status_reason: 'مستندات منتهية' },
    }))

    await supplierApi('offers').catch(() => undefined)

    await landsOn(router, 'dashboard-suspended')
    expect(router.options.history.state.reason).toBe('مستندات منتهية')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('keeps the session when the renewal cannot reach the server', async () => {
    const { router } = await useSession(expired, () => {
      throw new TypeError('Failed to fetch')
    })

    const error = (await supplierApi('offers').catch((caught: unknown) => caught)) as ApiError

    expect(error.status).toBe(0)
    expect(router.currentRoute.value.name).toBe('dashboard-quotes')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBe(expired)
  })

  it('signs out with the stored token as is, without renewing it', async () => {
    const { requests, session } = await useSession(expired, () => ({ data: [] }))

    await session.signOut()

    expect(requests.map((request) => [request.path, bearer(request)])).toEqual([
      ['supplier/auth/sign-out', expired],
    ])
  })
})
