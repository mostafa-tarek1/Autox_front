import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { readStoredToken, TOKEN_STORAGE_KEY, tokenExpiry, useAuthStore } from '@/stores/auth'

/** An unsigned JWT with the given `exp` (seconds). */
function jwt(exp: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${encode({ alg: 'HS256' })}.${encode({ sub: 7, exp })}.signature`
}

describe('auth store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('keeps the session across visits until the token expires', () => {
    const now = Date.UTC(2026, 11, 7, 10)
    const token = jwt(now / 1000 + 3600)
    useAuthStore().startSession(token)

    expect(readStoredToken(now)).toBe(token)
    expect(readStoredToken(now + 3601 * 1000)).toBeNull()
    expect(tokenExpiry(token)).toBe(now + 3600 * 1000)
  })

  it('restores the stored session once mounted', () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'opaque-token')
    const auth = useAuthStore()

    expect(auth.isSignedIn).toBe(false)
    auth.restore()
    expect(auth.isSignedIn).toBe(true)
  })

  it('signs out locally even when the server call fails', async () => {
    const { requests } = useFakeApi(() => ({ status: 401 }))
    const auth = useAuthStore()
    auth.startSession('opaque-token')

    await auth.signOut()

    expect(requests[0]?.path).toBe('auth/sign-out')
    expect(auth.isSignedIn).toBe(false)
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })
})
