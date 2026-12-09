import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { fetchSupplierMe, type SupplierMe } from '@/services/api/supplier/account'
import { supplierSignOut } from '@/services/api/supplier/auth'
import { tokenExpiry } from '@/services/api/token'

/** Apart from the trader's (`autox.trader.token`): the two sessions never share a token. */
export const SUPPLIER_TOKEN_STORAGE_KEY = 'autox.supplier.token'

/**
 * The signed-in supplier (spec 004), kept apart from the trader's session: someone may be both.
 * The JWT lives in localStorage (browser only), which stays the source of truth:
 * {@link readStoredSupplierToken} is what the API client and the route guard read. The reactive
 * `token` mirrors it once the app is mounted, so the first client render still matches the
 * pre-rendered (signed-out) markup.
 *
 * The token lasts 60 minutes and cannot be renewed (no `supplier/auth/refresh`): once it expires
 * the supplier signs in again by code.
 */
export const useSupplierSessionStore = defineStore('supplierSession', () => {
  const token = ref<string | null>(null)
  /** `GET supplier/me`, read once the dashboard is mounted. */
  const me = ref<SupplierMe | null>(null)

  const isSignedIn = computed(() => token.value !== null)

  /** Called once mounted: picks up a session from an earlier visit. */
  function restore(): void {
    token.value = readStoredSupplierToken()
  }

  function startSession(newToken: string): void {
    token.value = newToken
    me.value = null
    try {
      localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, newToken)
    } catch {
      // Private mode: the session lasts until the tab closes.
    }
  }

  /** Forgets the session locally (expired token, suspension, sign-out). */
  function clear(): void {
    token.value = null
    me.value = null
    try {
      localStorage.removeItem(SUPPLIER_TOKEN_STORAGE_KEY)
    } catch {
      // Nothing stored.
    }
  }

  let loading: Promise<SupplierMe> | null = null

  /** `GET supplier/me`, once for every header that asks at the same time. */
  function loadMe(): Promise<SupplierMe> {
    loading ??= fetchSupplierMe()
      .then((account) => (me.value = account))
      .finally(() => (loading = null))
    return loading
  }

  /** The supplier accepted `version` of the terms (`POST supplier/terms/accept`). */
  function markTermsAccepted(version: number): void {
    if (!me.value) {
      return
    }
    const blockers = me.value.readiness.blockers.filter(
      (blocker) => blocker !== 'terms_not_accepted',
    )
    me.value = {
      ...me.value,
      terms: { current_version: version, accepted: true },
      readiness: { can_sell: blockers.length === 0, blockers },
    }
  }

  /** The session ends here whatever the server answers (expired, suspended, offline). */
  async function signOut(): Promise<void> {
    const stored = readStoredSupplierToken()
    try {
      if (stored) {
        await supplierSignOut(stored)
      }
    } catch {
      // Expired, revoked or suspended already.
    } finally {
      clear()
    }
  }

  return {
    token,
    me,
    isSignedIn,
    restore,
    startSession,
    clear,
    loadMe,
    markTermsAccepted,
    signOut,
  }
})

/**
 * The stored supplier token, or `null` when there is none or it has expired (it cannot be
 * renewed). A token whose expiry cannot be read is left to the server.
 */
export function readStoredSupplierToken(now: number = Date.now()): string | null {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
  if (!stored) {
    return null
  }
  const expiresAt = tokenExpiry(stored)
  return expiresAt === null || expiresAt > now ? stored : null
}
