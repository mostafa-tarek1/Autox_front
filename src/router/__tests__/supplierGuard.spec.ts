import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { createAppRouter } from '@/router'
import {
  authRedirect,
  safeSupplierRedirect,
  supplierAuthRedirect,
  supplierTermsRedirect,
} from '@/router/authGuard'
import { supplierSessionHooks } from '@/router/supplierSession'
import { supplierApi } from '@/services/api/supplier/client'
import { SUPPLIER_TOKEN_STORAGE_KEY, useSupplierSessionStore } from '@/stores/supplierSession'

async function resolve(path: string) {
  const router = createAppRouter()
  await router.push(path)
  return router.currentRoute.value
}

describe('supplier guard', () => {
  it('sends a visitor without the supplier session to the supplier sign-in, then back', async () => {
    const quotes = await resolve('/dashboard/quotes')

    expect(supplierAuthRedirect(quotes, false)).toEqual({
      name: 'supplier-login',
      query: { redirect: '/dashboard/quotes' },
    })
    expect(supplierAuthRedirect(quotes, true)).toBeNull()
    // The trader's session opens no dashboard page, nor the supplier's a trader page.
    expect(authRedirect(quotes, false)).toBeNull()
    expect(supplierAuthRedirect(await resolve('/cart'), false)).toBeNull()
  })

  it('protects every dashboard page but the suspended and link PIN screens', async () => {
    const guarded = [
      '/dashboard',
      '/dashboard/welcome',
      '/dashboard/products',
      '/dashboard/products/catalog',
      '/dashboard/products/new',
      '/dashboard/products/excel-review',
      '/dashboard/quotes',
      '/dashboard/quotes/rfq-1/offer',
      '/dashboard/balance',
      '/dashboard/invoices',
      '/dashboard/invoices/inv-1',
      '/dashboard/profile',
      '/dashboard/terms',
    ]
    for (const path of guarded) {
      expect.soft({ path, redirect: supplierAuthRedirect(await resolve(path), false) }).toEqual({
        path,
        redirect: { name: 'supplier-login', query: { redirect: path } },
      })
    }
    for (const path of [
      '/dashboard/suspended',
      '/dashboard/pin',
      '/dashboard/login',
      '/dashboard/verify',
      '/availability/token-1',
      '/rfq/token-1',
    ]) {
      expect.soft({ path, redirect: supplierAuthRedirect(await resolve(path), false) }).toEqual({
        path,
        redirect: null,
      })
    }
  })

  it('opens a shipment SMS link on its drawer, after the supplier signs in', async () => {
    const linked = await resolve('/shipments/12')

    expect(linked.name).toBe('dashboard')
    expect(linked.query).toEqual({ shipment: '12' })
    expect(supplierAuthRedirect(linked, false)).toEqual({
      name: 'supplier-login',
      query: { redirect: '/dashboard?shipment=12' },
    })
    expect(safeSupplierRedirect('/dashboard?shipment=12')).toBe('/dashboard?shipment=12')
  })

  it('returns a supplier only to a dashboard page after sign-in', () => {
    expect(safeSupplierRedirect('/dashboard/quotes?page=2')).toBe('/dashboard/quotes?page=2')
    expect(safeSupplierRedirect('/dashboard')).toBe('/dashboard')
    expect(safeSupplierRedirect('/cart')).toBeNull()
    expect(safeSupplierRedirect('/dashboardx')).toBeNull()
    expect(safeSupplierRedirect('//evil.test/dashboard')).toBeNull()
  })
})

describe('terms before the dashboard (C-89)', () => {
  const waiting = { current_version: 3, accepted: false }
  const accepted = { current_version: 3, accepted: true }

  it('opens only the terms page until the supplier accepts, then back to the page', async () => {
    const load = vi.fn<() => Promise<typeof waiting>>(async () => waiting)
    const closed: Record<string, unknown> = {}
    const pages = [
      '/dashboard',
      '/dashboard/products/new',
      '/dashboard/balance',
      '/dashboard/profile',
      '/dashboard?shipment=12',
    ]
    for (const path of pages) {
      closed[path] = await supplierTermsRedirect(await resolve(path), undefined, load)
    }

    expect(closed).toEqual(
      Object.fromEntries(
        pages.map((path) => [path, { name: 'dashboard-terms', query: { redirect: path } }]),
      ),
    )
    expect(await supplierTermsRedirect(await resolve('/dashboard/terms'), waiting, load)).toBeNull()
  })

  it('reads the account again until the terms are accepted, and not after', async () => {
    const page = await resolve('/dashboard/products')
    const load = vi.fn<() => Promise<typeof accepted>>(async () => accepted)

    // Accepted since, on another device: the page opens.
    expect(await supplierTermsRedirect(page, waiting, load)).toBeNull()
    expect(load).toHaveBeenCalledTimes(1)

    expect(await supplierTermsRedirect(page, accepted, load)).toBeNull()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('leaves the other pages alone, and opens when there is nothing to accept', async () => {
    const load = vi.fn<() => Promise<typeof waiting>>(async () => waiting)
    for (const path of ['/cart', '/dashboard/login', '/availability/token-1', '/rfq/token-1']) {
      await supplierTermsRedirect(await resolve(path), undefined, load)
    }
    expect(load).not.toHaveBeenCalled()

    const page = await resolve('/dashboard')
    const nonePublished = async () => ({ current_version: null, accepted: false })
    const offline = async () => Promise.reject(new Error('offline'))
    expect(await supplierTermsRedirect(page, undefined, nonePublished)).toBeNull()
    expect(await supplierTermsRedirect(page, undefined, offline)).toBeNull()
  })
})

describe("the supplier session's hooks", () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  async function signedInAt(path: string, reply: FakeReply) {
    localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, 'supplier-token')
    const router = createAppRouter()
    await router.push(path)
    const session = useSupplierSessionStore()
    session.restore()
    useFakeApi(() => reply, { supplier: supplierSessionHooks(router, session) })
    return { router, session }
  }

  it('ends the session on a 401 and asks to sign in again, back to the page', async () => {
    const { router, session } = await signedInAt('/dashboard/quotes', {
      status: 401,
      message: 'Unauthenticated.',
    })

    await expect(supplierApi('me')).rejects.toMatchObject({ status: 401 })

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('supplier-login'))
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard/quotes')
    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('shows the suspended screen with the reason, the session ended', async () => {
    const { router } = await signedInAt('/dashboard', {
      status: 403,
      message: 'حسابك موقوف. تواصل مع Parts X.',
      data: { status: 'suspended', status_reason: 'مستندات منتهية' },
    })

    await expect(supplierApi('offers')).rejects.toMatchObject({ status: 403 })

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('dashboard-suspended'))
    expect(router.options.history.state.reason).toBe('مستندات منتهية')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('opens the terms page when the current terms are not accepted yet', async () => {
    const { router } = await signedInAt('/dashboard/products', {
      status: 403,
      message: 'وافق على الشروط أولًا.',
      data: { terms_version: 3 },
    })

    await expect(supplierApi('offers', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 403,
    })

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('dashboard-terms'))
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard/products')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBe('supplier-token')
  })
})
