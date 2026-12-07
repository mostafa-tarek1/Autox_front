import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import {
  fetchTraderAccount,
  refreshSession,
  signOut as apiSignOut,
  type TraderAccount,
} from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { isRenewable, needsRenewal } from '@/services/api/token'

export { tokenExpiry } from '@/services/api/token'

export const TOKEN_STORAGE_KEY = 'autox.trader.token'

/** Held by the tab renewing the token, so another tab waits and takes the new one. */
const RENEWAL_LOCK = 'autox.trader.token.renewal'

/**
 * The signed-in trader. The JWT is kept in localStorage (browser only), which stays the source of
 * truth: {@link readStoredToken} is what the API client and the route guard read. The reactive
 * `token` mirrors it for the UI and is filled once the app is mounted, so the first client render
 * still matches the pre-rendered (signed-out) markup.
 *
 * An expired token is still a session for two weeks from the code sign-in: the API client renews
 * it with {@link renew} before it is sent.
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const account = ref<TraderAccount | null>(null)

  const isSignedIn = computed(() => token.value !== null)

  /** Called once mounted: picks up a session from an earlier visit. */
  function restore(): void {
    token.value = readStoredToken()
  }

  function startSession(newToken: string): void {
    token.value = newToken
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken)
    } catch {
      // Private mode: the session lasts until the tab closes.
    }
  }

  /** Forgets the session locally (expired token, sign-out). */
  function clear(): void {
    token.value = null
    account.value = null
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    } catch {
      // Nothing stored.
    }
  }

  /**
   * `auth/refresh` for the API client, which runs one at a time in this tab. Other tabs share the
   * token, and renewing revokes it: under a lock across tabs, a tab that waited finds the token the
   * first one stored and uses it instead. Rejects with the refusal (`401`: the session is over).
   */
  function renew(stale: string): Promise<string> {
    return withRenewalLock(async () => {
      const stored = readStoredToken()
      if (!stored) {
        throw new ApiError(401, 'No session to renew.')
      }
      if (stored !== stale && !needsRenewal(stored)) {
        token.value = stored
        return stored
      }
      const session = await refreshSession(stored)
      startSession(session.token)
      return session.token
    })
  }

  async function loadAccount(): Promise<TraderAccount> {
    account.value = await fetchTraderAccount()
    return account.value
  }

  /** The server call cannot fail for the trader: the session is dropped whatever it answers. */
  async function signOut(): Promise<void> {
    try {
      await apiSignOut(readStoredToken())
    } catch {
      // Expired or revoked already.
    } finally {
      clear()
    }
  }

  return {
    token,
    account,
    isSignedIn,
    restore,
    startSession,
    clear,
    renew,
    loadAccount,
    signOut,
  }
})

/**
 * The stored token, or `null` when there is none or it can no longer be renewed (two weeks after
 * the code sign-in). It may have expired: the API client renews it before sending it.
 */
export function readStoredToken(now: number = Date.now()): string | null {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
  return stored && isRenewable(stored, now) ? stored : null
}

/** Web Locks where the browser has them; otherwise this tab's own order is enough. */
function withRenewalLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? locks.request(RENEWAL_LOCK, work) : work()
}
