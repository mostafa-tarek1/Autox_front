import { api, type TraderAccountStatus } from '@/services/api/client'

/**
 * Trader sign-in by SMS code (spec 003): `auth/sign-in` sends a code and returns its `otp_token`,
 * `auth/verify` trades token + code for a JWT (60 min), which `auth/refresh` renews for two weeks
 * from that sign-in.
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
    /** When the server takes a request for another code (its resend cooldown). */
    resend_available_at?: string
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
  organization: {
    name: string
    commercial_register: string
    vat_number: string
    /** Spec 023 §11: `null` until given; absent on older servers. */
    unified_number?: string | null
    /** The national address as text (the proof document is a file in `documents`). */
    national_address?: string | null
  }
  default_address: TraderAddress | null
  address_complete: boolean
  /** On file. `url` serves the file to its owner only: fetched with the token (C-286). */
  documents?: Array<{
    type: string
    type_label: string
    original_name: string
    uploaded_at: string
    url?: string | null
  }>
  /** Every document type, with or without a file: the design's eye shows where there is one. */
  document_files?: Partial<Record<string, { has_file: boolean; url: string | null }>>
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

/**
 * `POST auth/refresh` with the current token, even expired: a new token (the same reply as
 * `auth/verify`), and `token` stops working. `401` once two weeks have passed since the code
 * sign-in, or the token was revoked; `403` (`data.status`) suspended.
 */
export function refreshSession(token: string): Promise<VerifiedSession> {
  return api<VerifiedSession>('auth/refresh', { method: 'POST', token })
}

/** Always succeeds on the server's side, even with an expired token (sent as is, not renewed). */
export async function signOut(token: string | null): Promise<void> {
  await api<unknown>('auth/sign-out', { method: 'POST', token })
}

export function fetchTraderAccount(): Promise<TraderAccount> {
  return api<TraderAccount>('traders/me')
}

/** The documents the design names; the API may list others (`label` names them). */
export type TraderDocumentType = 'commercial_register' | 'vat_certificate' | 'national_address'

/** `GET traders/registration-requirements`: what registration and resubmission ask for. */
export interface RegistrationRequirements {
  /** Every type, in order; `required` follows the admin's «المستندات المطلوبة» setting. */
  documents: Array<{ type: string; label: string; required: boolean }>
  /** Per file. */
  max_file_kb: number
  /** MIME types. */
  accepted_types: string[]
}

/**
 * The API's own defaults: the form uses them until the requirements arrive, or when they cannot
 * be read (a `422` on `documents.<type>` has the last word anyway).
 */
export const DEFAULT_REGISTRATION_REQUIREMENTS: RegistrationRequirements = {
  documents: [
    { type: 'commercial_register', label: '', required: true },
    { type: 'vat_certificate', label: '', required: true },
    { type: 'national_address', label: '', required: true },
  ],
  max_file_kb: 5120,
  accepted_types: ['application/pdf', 'image/jpeg', 'image/png'],
}

/** Public, 30 a minute. Follows the admin's settings. */
export function fetchRegistrationRequirements(): Promise<RegistrationRequirements> {
  return api<RegistrationRequirements>('traders/registration-requirements')
}

/** File extensions by MIME type, in the order the copy names them («PNG أو JPG أو PDF»). */
const EXTENSIONS: ReadonlyArray<[mime: string, extensions: string[]]> = [
  ['image/png', ['.png']],
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['application/pdf', ['.pdf']],
  ['image/webp', ['.webp']],
]

/** The extensions a file input takes for these MIME types (`.png,.jpg,.jpeg,.pdf`). */
export function acceptedExtensions(types: readonly string[]): string[] {
  return EXTENSIONS.filter(([mime]) => types.includes(mime)).flatMap(([, list]) => list)
}

/** What registration and resubmission send, the phone aside (spec 022: no city, no address). */
export interface TraderApplication {
  name: string
  email: string
  organization_name: string
  /** 10 digits; the server ignores spaces and dashes. */
  commercial_register: string
  /** 15 digits, starting and ending with 3. */
  vat_number: string
  /** 10 digits starting with 7; optional, sent when given (spec 023 §11). */
  unified_number?: string
  /**
   * The national address as text, up to 500 characters; optional. A resubmission replaces the
   * company details, so it sends the stored one again to keep it.
   */
  national_address?: string
  /** By document type (`documents[<type>]`). */
  documents: Partial<Record<string, File>>
}

/**
 * `POST traders/register` (multipart, 5 a minute) texts a code to the number: verify it with
 * {@link verifyCode}, which signs the trader in, under review. Sending it again before verifying
 * refreshes the registration (same email only). Refusals carry `data.code` next to the message:
 * `409` phone_registered, organization_registered, email_taken, pending_email_conflict,
 * account_rejected; `422` registration_not_possible, or field errors.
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
 * the account, back `under_review`. Refusals (`data.code`): `403` resubmission_closed,
 * not_allowed_in_status; `422` missing_documents, registration_not_possible, or field errors;
 * `409` organization_registered, email_taken.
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
    if (value) {
      form.append(key, value)
    }
  }
  for (const [type, file] of Object.entries(documents)) {
    if (file) {
      form.append(`documents[${type}]`, file)
    }
  }
  return form
}

/** The support contacts shown to rejected and suspended traders (spec 022 §2). */
export interface SupportContact {
  phone: string
  whatsapp: string
  /** The contact section's email (spec 023 §6): may be `""`, absent on older servers. */
  email?: string
}

/** Public `GET structures/contact`; `404` until the admin publishes the contact section. */
export function fetchSupportContact(): Promise<SupportContact> {
  return api<SupportContact>('structures/contact')
}

/** Public `GET structures/footer`: its email and phone stand in for the contact section's. */
export interface FooterContact {
  email: string
  phone: string
  whatsapp: string
  /** `icon` is a Tabler name (`brand-facebook`, `brand-x`…), `null` when left empty. */
  social_links?: Array<{ url: string; icon: string | null }>
  /** AutoX's VAT number, from the invoicing settings; `""` until it is set (C-287). */
  vat_number?: string
}

export function fetchFooterContact(): Promise<FooterContact> {
  return api<FooterContact>('structures/footer')
}
