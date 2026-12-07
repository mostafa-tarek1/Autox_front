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
  /** On file; the API gives no link to open them. */
  documents?: Array<{
    type: string
    type_label: string
    original_name: string
    uploaded_at: string
  }>
  /** Company-details changes waiting for the admin (one per kind). */
  pending_change_requests?: Array<{
    id: number
    kind: string
    kind_label: string
    created_at: string
  }>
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

/** Documents a trader uploads as `documents[<type>]` (PDF, JPG or PNG). */
export type TraderDocumentType = 'commercial_register' | 'vat_certificate' | 'national_address'

/**
 * The documents registration asks for, in the design's order. Which are required, and their size
 * limit, are admin settings the API does not expose (default: all three, 5 MB each): the form
 * assumes the default, and a `422` on `documents.<type>` has the last word.
 */
export const REGISTRATION_DOCUMENTS: ReadonlyArray<{
  type: TraderDocumentType
  required: boolean
}> = [
  { type: 'commercial_register', required: true },
  { type: 'vat_certificate', required: true },
  { type: 'national_address', required: true },
]

/** What registration and resubmission send, the phone aside (spec 022: no city, no address). */
export interface TraderApplication {
  name: string
  email: string
  organization_name: string
  /** 10 digits; the server ignores spaces and dashes. */
  commercial_register: string
  /** 15 digits, starting and ending with 3. */
  vat_number: string
  documents: Partial<Record<TraderDocumentType, File>>
}

/**
 * `POST traders/register` (multipart, 5 a minute) texts a code to the number: verify it with
 * {@link verifyCode}, which signs the trader in, under review. Sending it again before verifying
 * refreshes the registration (same email only). Refusals carry only their message (no
 * `data.code`): `409` phone_registered, organization_registered, email_taken,
 * pending_email_conflict, account_rejected; `422` registration_not_possible, or field errors.
 */
export function registerTrader(
  application: TraderApplication & { phone: string },
): Promise<OtpChallenge> {
  return api<OtpChallenge>('traders/register', {
    method: 'POST',
    body: applicationForm(application),
  })
}

/**
 * `POST traders/me/resubmit` (multipart): a rejected trader the admin let resubmit (`can_resubmit`),
 * once. No phone; a document sent replaces the one of its type, the others stay on file. Returns
 * the account, back `under_review`. `403` resubmission_closed (or no longer rejected), `422`
 * missing_documents (message only) or field errors, `409` organization_registered, email_taken.
 */
export function resubmitApplication(application: TraderApplication): Promise<TraderAccount> {
  return api<TraderAccount>('traders/me/resubmit', {
    method: 'POST',
    body: applicationForm(application),
  })
}

function applicationForm({
  documents,
  ...fields
}: TraderApplication & { phone?: string }): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value)
  }
  for (const [type, file] of Object.entries(documents)) {
    if (file) {
      form.append(`documents[${type}]`, file)
    }
  }
  return form
}

/** The support numbers shown to rejected and suspended traders (spec 022 §2). */
export interface SupportContact {
  phone: string
  whatsapp: string
}

/** Public `GET structures/contact`; `404` until the admin publishes the contact section. */
export function fetchSupportContact(): Promise<SupportContact> {
  return api<SupportContact>('structures/contact')
}
