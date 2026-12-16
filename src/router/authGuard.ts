import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

import type { TraderAccountStatus } from '@/services/api/client'
import type { SupplierMe } from '@/services/api/supplier/account'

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
 * Where a signed-in supplier goes instead of any other dashboard page until it accepts the terms in
 * force: the terms page, right after the sign-in (C-89), then back (`?redirect=`). `known` is what
 * `GET supplier/me` said last: only an acceptance is taken as it is. With no terms published there
 * is nothing to accept, so the page opens; so it does when the read fails, and its calls' 403
 * decides.
 */
export async function supplierTermsRedirect(
  to: Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta'>,
  known: SupplierMe['terms'] | undefined,
  load: () => Promise<SupplierMe['terms']>,
): Promise<RouteLocationRaw | null> {
  if (to.meta.signedIn !== 'supplier' || to.name === 'dashboard-terms' || known?.accepted) {
    return null
  }
  try {
    const terms = await load()
    return terms.accepted || terms.current_version === null
      ? null
      : { name: 'dashboard-terms', query: { redirect: to.fullPath } }
  } catch {
    return null
  }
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
 * Where a signed-in trader goes instead of a platform page (`meta.signedIn: 'trader'`) while the
 * account is not approved: its status screen, before the page opens, so it never shows for a
 * moment (spec 003 FR-001). `known` is the status read last: only «approved» is taken as it is;
 * any other is read again (`load`, `GET traders/me`), since the admin may have approved it since.
 * A failed read lets the page open, and its calls' 403 decides.
 */
export async function approvalRedirect(
  to: Pick<RouteLocationNormalized, 'meta'>,
  known: TraderAccountStatus | undefined,
  load: () => Promise<TraderAccountStatus>,
): Promise<RouteLocationRaw | null> {
  if (to.meta.signedIn !== 'trader' || known === 'approved') {
    return null
  }
  try {
    return accountStatusRoute(await load())
  } catch {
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
