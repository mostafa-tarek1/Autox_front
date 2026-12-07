/**
 * What the app reads from a trader's JWT (unsigned read: the server checks the signature). `exp`
 * says when to renew it (60 min); `iat` is when the trader signed in with a code, kept by every
 * `auth/refresh`, so it says when renewing stops working (two weeks later).
 */

/** How long after the code sign-in `auth/refresh` still answers (the API's `refresh_ttl`). */
export const RENEWAL_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

/** Renewed this long before it expires, so a request never leaves with a token about to lapse. */
export const RENEW_BEFORE_MS = 60 * 1000

/** Milliseconds since epoch from the JWT's `exp`, or `null` when it cannot be read. */
export function tokenExpiry(token: string): number | null {
  return timeClaim(token, 'exp')
}

/** When the session began (`iat`, kept across renewals), or `null` when it cannot be read. */
export function tokenSignedInAt(token: string): number | null {
  return timeClaim(token, 'iat')
}

/** Expired, or about to: renew it before sending it. An unreadable token is left to the server. */
export function needsRenewal(token: string, now: number = Date.now()): boolean {
  const expiresAt = tokenExpiry(token)
  return expiresAt !== null && expiresAt - now < RENEW_BEFORE_MS
}

/** Still a session: valid, or expired but renewable (within two weeks of the sign-in). */
export function isRenewable(token: string, now: number = Date.now()): boolean {
  const signedInAt = tokenSignedInAt(token)
  if (signedInAt !== null) {
    return signedInAt + RENEWAL_WINDOW_MS > now
  }
  const expiresAt = tokenExpiry(token)
  return expiresAt === null || expiresAt > now
}

function timeClaim(token: string, claim: 'exp' | 'iat'): number | null {
  const payload = token.split('.')[1]
  if (!payload) {
    return null
  }
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const value = (JSON.parse(json) as Record<string, unknown>)[claim]
    return typeof value === 'number' ? value * 1000 : null
  } catch {
    return null
  }
}
