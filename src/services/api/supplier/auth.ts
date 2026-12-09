import type { OtpChallenge } from '@/services/api/auth'
import type { SupplierMe } from '@/services/api/supplier/account'
import { supplierApi } from '@/services/api/supplier/client'

/**
 * Supplier sign-in by SMS code (spec 004 §الدخول): the same steps as the trader's (`sign-in` sends
 * a code, `verify` trades it for a JWT), under `supplier/auth/`. The JWT lasts 60 minutes and
 * cannot be renewed (there is no `supplier/auth/refresh`): a `401` means signing in again.
 *
 * These calls send no token: a supplier who signs in has none, or an old one.
 */

/** The account as `auth/verify` returns it: `me` without its terms, readiness and profile. */
export type SignedInSupplier = Omit<SupplierMe, 'terms' | 'readiness' | 'profile'>

export interface SupplierSession {
  token: string
  supplier: SignedInSupplier
}

/** `404` = not a supplier's number, `403` = suspended (`data.status_reason`). 15 a minute. */
export function supplierSignIn(phone: string): Promise<OtpChallenge> {
  return supplierApi<OtpChallenge>('auth/sign-in', {
    method: 'POST',
    body: { phone },
    token: null,
  })
}

/** `400` = wrong or expired code, `429` = too many tries, `403` = suspended. 10 a minute. */
export function supplierVerifyCode(otpToken: string, code: string): Promise<SupplierSession> {
  return supplierApi<SupplierSession>('auth/verify', {
    method: 'POST',
    body: { otp_token: otpToken, code },
    token: null,
  })
}

/** A new code and `otp_token` once the resend cooldown is over. 5 a minute. */
export function supplierResendCode(otpToken: string): Promise<OtpChallenge> {
  return supplierApi<OtpChallenge>('auth/resend', {
    method: 'POST',
    body: { otp_token: otpToken },
    token: null,
  })
}

/** Revokes `token`. The server answers `200` for any valid token, `403` for a suspended one. */
export async function supplierSignOut(token: string): Promise<void> {
  await supplierApi<unknown>('auth/sign-out', { method: 'POST', token })
}
