import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

import type { TraderAccountStatus } from '@/services/api/client'

/**
 * Where a visitor goes instead of a page that needs a signed-in trader (`meta.signedIn`): the site
 * root shows the guest landing page; any other page sends them to sign in and brings them back
 * afterwards (`?redirect=`), e.g. the payment result link of an SMS opened on another device.
 */
export function authRedirect(
  to: Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta'>,
  signedIn: boolean,
): RouteLocationRaw | null {
  if (to.meta.signedIn !== 'trader' || signedIn) {
    return null
  }
  if (to.name === 'home') {
    return { name: 'landing' }
  }
  return { name: 'login', query: { redirect: to.fullPath } }
}

/**
 * Where a visitor goes instead of a supplier dashboard page (`meta.signedIn: 'supplier'`) without
 * the supplier's session: the supplier sign-in, then back to the page (`?redirect=`).
 */
export function supplierAuthRedirect(
  to: Pick<RouteLocationNormalized, 'fullPath' | 'meta'>,
  signedIn: boolean,
): RouteLocationRaw | null {
  if (to.meta.signedIn !== 'supplier' || signedIn) {
    return null
  }
  return { name: 'supplier-login', query: { redirect: to.fullPath } }
}

/**
 * The screen for a trader whose account cannot use the platform (sign-in, or a 403 from
 * `trader.approved`); `null` for an approved account.
 */
export function accountStatusRoute(status: TraderAccountStatus): RouteLocationRaw | null {
  switch (status) {
    case 'unverified':
    case 'under_review':
      return { name: 'pending-approval' }
    case 'rejected':
      return { name: 'account-rejected' }
    case 'suspended':
      return { name: 'account-suspended' }
    default:
      return null
  }
}

/**
 * The page to return to after sign-in, from `?redirect=`. Only a path inside the app is accepted
 * (`/payments/X4TE3RD8KD`), never another site (`//evil.test`, `https://…`).
 */
export function safeRedirect(value: unknown): string | null {
  const path = Array.isArray(value) ? value[0] : value
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    return null
  }
  return path.includes('\\') ? null : path
}

/** {@link safeRedirect} for the supplier: a dashboard page only (`/dashboard/quotes`). */
export function safeSupplierRedirect(value: unknown): string | null {
  const path = safeRedirect(value)
  return path && /^\/dashboard(?:[/?#]|$)/.test(path) ? path : null
}
