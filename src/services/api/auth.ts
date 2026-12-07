import { api, type TraderAccountStatus } from '@/services/api/client'

/**
 * Trader sign-in by SMS code (spec 003): `auth/sign-in` sends a code and returns its `otp_token`,
 * `auth/verify` trades token + code for a JWT (60 min, no refresh: sign in again).
 */

export interface OtpChallenge {
  otp_token: string
  expires_in_minutes: number
  verification: {
    otp_token: string
    identifier: string
    masked_identifier: string
    channel: string
    code_length: number
    expires_at: string
  }
}

/** The account as `auth/verify` returns it. */
export interface SignedInTrader {
  id: number
  name: string
  phone: string
  email?: string
  status: TraderAccountStatus
  status_reason?: string
  can_use_platform: boolean
}

export interface VerifiedSession {
  token: string
  user: SignedInTrader
}

export interface TraderAddress {
  id: number
  delivery_city: { id: number; name: string }
  address: string
  is_default: boolean
}

/** `GET traders/me` (specs 003 and 022). */
export interface TraderAccount {
  id: number
  name: string
  phone: string
  email: string
  status: TraderAccountStatus
  status_label: string
  status_reason: string | null
  can_use_platform: boolean
  can_resubmit: boolean
  organization: { name: string; commercial_register: string; vat_number: string }
  default_address: TraderAddress | null
  address_complete: boolean
}

/** `404` = number not registered, `403` = suspended (`data.status_reason`). */
export function signIn(phone: string): Promise<OtpChallenge> {
  return api<OtpChallenge>('auth/sign-in', { method: 'POST', body: { phone } })
}

/** `400` = wrong or expired code, `429` = too many tries (`reason`, `retry_after_seconds`). */
export function verifyCode(otpToken: string, code: string): Promise<VerifiedSession> {
  return api<VerifiedSession>('auth/verify', {
    method: 'POST',
    body: { otp_token: otpToken, code },
  })
}

export function resendCode(otpToken: string): Promise<OtpChallenge> {
  return api<OtpChallenge>('auth/resend', { method: 'POST', body: { otp_token: otpToken } })
}

/** Always succeeds on the server's side, even with an expired token. */
export async function signOut(): Promise<void> {
  await api<unknown>('auth/sign-out', { method: 'POST' })
}

export function fetchTraderAccount(): Promise<TraderAccount> {
  return api<TraderAccount>('traders/me')
}
