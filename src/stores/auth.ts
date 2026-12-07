import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { fetchTraderAccount, signOut as apiSignOut, type TraderAccount } from '@/services/api/auth'

export const TOKEN_STORAGE_KEY = 'autox.trader.token'

/**
 * The signed-in trader. The JWT is kept in localStorage (browser only), which stays the source of
 * truth: {@link readStoredToken} is what the API client and the route guard read. The reactive
 * `token` mirrors it for the UI and is filled once the app is mounted, so the first client render
 * still matches the pre-rendered (signed-out) markup.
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

  async function loadAccount(): Promise<TraderAccount> {
    account.value = await fetchTraderAccount()
    return account.value
  }

  /** The server call cannot fail for the trader: the session is dropped whatever it answers. */
  async function signOut(): Promise<void> {
    try {
      await apiSignOut()
    } catch {
      // Expired or revoked already.
    } finally {
      clear()
    }
  }

  return { token, account, isSignedIn, restore, startSession, clear, loadAccount, signOut }
})

/** The stored token, or `null` when there is none or it has expired (by its `exp` claim). */
export function readStoredToken(now: number = Date.now()): string | null {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
  if (!stored) {
    return null
  }
  const expiresAt = tokenExpiry(stored)
  return expiresAt === null || expiresAt > now ? stored : null
}

/** Milliseconds since epoch from the JWT's `exp`, or `null` when it cannot be read. */
export function tokenExpiry(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) {
    return null
  }
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = (JSON.parse(json) as { exp?: unknown }).exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}
