import { describe, expect, it } from 'vitest'

import {
  accountStatusRoute,
  approvalRedirect,
  authRedirect,
  safeRedirect,
} from '@/router/authGuard'
import { createAppRouter } from '@/router'
import type { TraderAccountStatus } from '@/services/api/client'

async function resolve(path: string) {
  const router = createAppRouter()
  await router.push(path)
  return router.currentRoute.value
}

describe('auth guard', () => {
  it('sends a signed-out visitor to sign in and back to the page afterwards', async () => {
    const cart = await resolve('/cart')

    expect(authRedirect(cart, false)).toEqual({ name: 'login', query: { redirect: '/cart' } })
    expect(authRedirect(cart, true)).toBeNull()
  })

  it('shows the guest landing page instead of the catalog home', async () => {
    expect(authRedirect(await resolve('/'), false)).toEqual({ name: 'landing' })
  })

  it('protects every trader page and leaves the public and auth pages open', async () => {
    for (const path of ['/offers', '/orders', '/quotes', '/account', '/wallet', '/vouchers']) {
      expect.soft({ path, redirect: authRedirect(await resolve(path), false) }).not.toMatchObject({
        redirect: null,
      })
    }
    for (const path of ['/login', '/verify', '/landing', '/contact', '/terms']) {
      expect.soft({ path, redirect: authRedirect(await resolve(path), false) }).toEqual({
        path,
        redirect: null,
      })
    }
  })

  it('accepts only a path inside the app as the page to return to', () => {
    expect(safeRedirect('/payments/X4TE3RD8KD')).toBe('/payments/X4TE3RD8KD')
    expect(safeRedirect(['/cart'])).toBe('/cart')
    expect(safeRedirect('//evil.test/x')).toBeNull()
    expect(safeRedirect('https://evil.test')).toBeNull()
    expect(safeRedirect('/\\evil.test')).toBeNull()
    expect(safeRedirect(undefined)).toBeNull()
  })

  it('sends each account status to its screen', () => {
    expect(accountStatusRoute('approved')).toBeNull()
    expect(accountStatusRoute('under_review')).toEqual({ name: 'pending-approval' })
    expect(accountStatusRoute('unverified')).toEqual({ name: 'pending-approval' })
    expect(accountStatusRoute('rejected')).toEqual({ name: 'account-rejected' })
    expect(accountStatusRoute('suspended')).toEqual({ name: 'account-suspended' })
  })

  it('keeps a trader under review or rejected off the platform pages, reading the status again', async () => {
    const platform = { meta: { signedIn: 'trader' as const } }
    const reads: string[] = []
    const read = (status: TraderAccountStatus) => async () => {
      reads.push(status)
      return status
    }

    // Known as under review: read again, still under review → its screen, not the page.
    expect(await approvalRedirect(platform, 'under_review', read('under_review'))).toEqual({
      name: 'pending-approval',
    })
    // Approved since: the page opens.
    expect(await approvalRedirect(platform, 'under_review', read('approved'))).toBeNull()
    expect(await approvalRedirect(platform, undefined, read('rejected'))).toEqual({
      name: 'account-rejected',
    })
    expect(reads).toEqual(['under_review', 'approved', 'rejected'])

    // Known as approved: no read. A page for guests or anyone: no read either.
    expect(await approvalRedirect(platform, 'approved', read('rejected'))).toBeNull()
    expect(await approvalRedirect({ meta: {} }, undefined, read('rejected'))).toBeNull()
    expect(reads).toHaveLength(3)

    // The read failed (offline): the page opens and its calls' 403 decides.
    const failed = async (): Promise<TraderAccountStatus> => {
      throw new Error('offline')
    }
    expect(await approvalRedirect(platform, undefined, failed)).toBeNull()
  })
})
