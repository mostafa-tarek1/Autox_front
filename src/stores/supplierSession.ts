import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { ApiError } from '@/services/api/client'
import { fetchSupplierMe, type SupplierMe } from '@/services/api/supplier/account'
import { refreshSupplierSession, supplierSignOut } from '@/services/api/supplier/auth'
import { isRenewable, needsRenewal } from '@/services/api/token'

/** Apart from the trader's (`autox.trader.token`): the two sessions never share a token. */
export const SUPPLIER_TOKEN_STORAGE_KEY = 'autox.supplier.token'

/** Held by the tab renewing the supplier's token, so another tab waits and takes the new one. */
export const SUPPLIER_RENEWAL_LOCK = 'autox.supplier.token.renewal'

/**
 * The signed-in supplier (spec 004), kept apart from the trader's session: someone may be both.
 * The JWT lives in localStorage (browser only), which stays the source of truth:
 * {@link readStoredSupplierToken} is what the API client and the route guard read. The reactive
 * `token` mirrors it once the app is mounted, so the first client render still matches the
 * pre-rendered (signed-out) markup.
 *
 * An expired token is still a session for two weeks from the code sign-in (spec 025 §1): the API
 * client renews it with {@link renew} before it is sent. Past that, the supplier signs in again.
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
    keep(newToken)
    me.value = null
  }

  /** The same session's new token (a renewal): the account read so far stays. */
  function keep(newToken: string): void {
    token.value = newToken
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

  /**
   * `supplier/auth/refresh` for the API client, which runs one at a time in this tab. Other tabs
   * share the token, and renewing revokes it (a second renewal of the same token gets `401`): under
   * a lock across tabs, a tab that waited finds the token the first one stored and uses it instead.
   * Without Web Locks two tabs may both renew: the one refused takes the token the other stored, if
   * there is one by then. Rejects with the refusal (`401`: the session is over).
   */
  function renew(stale: string): Promise<string> {
    return withRenewalLock(async () => {
      const stored = readStoredSupplierToken()
      if (!stored) {
        throw new ApiError(401, 'No supplier session to renew.')
      }
      const renewedElsewhere = takeNewer(stored, stale)
      if (renewedElsewhere) {
        return renewedElsewhere
      }
      try {
        const session = await refreshSupplierSession(stored)
        keep(session.token)
        return session.token
      } catch (error) {
        const latest =
          error instanceof ApiError && error.status === 401 ? takeNewer(null, stored) : null
        if (latest) {
          return latest
        }
        throw error
      }
    })
  }

  /**
   * The stored token when another tab renewed `replaced` (it differs and is fresh), mirrored here;
   * otherwise `null`. `stored` saves reading it again.
   */
  function takeNewer(stored: string | null, replaced: string): string | null {
    const latest = stored ?? readStoredSupplierToken()
    if (!latest || latest === replaced || needsRenewal(latest)) {
      return null
    }
    token.value = latest
    return latest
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

  /** A call was refused until `version` of the terms is accepted: what was read before is old. */
  function markTermsRequired(version: number | null): void {
    if (me.value) {
      me.value = { ...me.value, terms: { current_version: version, accepted: false } }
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
    renew,
    loadMe,
    markTermsAccepted,
    markTermsRequired,
    signOut,
  }
})

/**
 * The stored supplier token, or `null` when there is none or it can no longer be renewed (two
 * weeks after the code sign-in). It may have expired: the API client renews it before sending it.
 * A token whose dates cannot be read is left to the server.
 */
export function readStoredSupplierToken(now: number = Date.now()): string | null {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
  return stored && isRenewable(stored, now) ? stored : null
}

/** Web Locks where the browser has them; otherwise this tab's own order is enough. */
function withRenewalLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? locks.request(SUPPLIER_RENEWAL_LOCK, work) : work()
}
