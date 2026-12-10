import type { OtpChallenge } from '@/services/api/auth'
import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/** Why a supplier cannot sell yet (spec 004 §`GET me`), in this order. */
export type SupplierBlocker = 'suspended' | 'terms_not_accepted'

/** `GET supplier/me` (spec 004 §`GET me`, 017: `is_vat_registered`, `vat_number` may be `null`). */
export interface SupplierMe {
  id: number
  organization_name: string
  contact_name: string
  phone: string
  email: string | null
  commercial_register: string | null
  is_vat_registered: boolean
  vat_number: string | null
  status: 'active' | 'suspended'
  status_label: string
  terms: { current_version: number | null; accepted: boolean }
  readiness: { can_sell: boolean; blockers: SupplierBlocker[] }
  /**
   * `has_bank_account`: an approved account; `bank_change_pending`: something awaits review;
   * `has_pin`: the WhatsApp links' PIN was chosen (spec 022 §4, §5; the PIN itself is only under
   * `supplier/pin`).
   */
  profile: { has_bank_account: boolean; bank_change_pending: boolean; has_pin: boolean }
  /**
   * The rest is spec 025 §17–18 (phase 4), optional until a server sends it: the unified number
   * (10 digits from 7) and national address the admin keeps, the three documents (always in this
   * order, `url` `null` without a file), and the requests awaiting the admin's approval.
   */
  unified_number?: string | null
  national_address?: string | null
  documents?: SupplierDocument[]
  pending_changes?: SupplierPendingChanges
}

export type SupplierDocumentType = 'commercial_register' | 'vat_certificate' | 'national_address'

export interface SupplierDocument {
  type: SupplierDocumentType
  type_label: string
  /** `GET supplier/documents/{type}` (the file inline, with the supplier's token), or `null`. */
  url: string | null
  uploaded_at: string | null
}

/** What waits for the admin: the old values stay in force until then (025 §18). */
export interface SupplierPendingChanges {
  profile: {
    id: number
    created_at: string
    /** The API's field names (`contact_name`, `email`, `organization_name`…). */
    fields: string[]
    documents: SupplierDocumentType[]
  } | null
  phone: { id: number; phone: string; created_at: string } | null
}

export type SupplierChangeRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface SupplierChangeRequest {
  id: number
  kind: 'profile' | 'phone'
  kind_label: string
  status: SupplierChangeRequestStatus
  status_label: string
  /** `old` stays the value before the approval, even once the request is decided. */
  changes: Array<{ field: string; label: string; old: string | null; new: string | null }>
  documents: Array<{ type: SupplierDocumentType; type_label: string }>
  /** Why the admin refused it (`rejected`). */
  reason: string | null
  created_at: string
  reviewed_at: string | null
}

export interface SupplierChangeRequestPage {
  change_requests: SupplierChangeRequest[]
  meta: PageMeta
}

export function fetchSupplierMe(): Promise<SupplierMe> {
  return supplierApi<SupplierMe>('me')
}

/**
 * Asks the admin to change the supplier's details (025 §18, multipart): any of `organization_name`,
 * `contact_name`, `email`, `commercial_register`, `unified_number`, `national_address`, and the
 * files `documents[commercial_register|vat_certificate|national_address]`. Only what differs is
 * kept. `422 nothing_to_change`, `422 change_not_possible` (held by someone else, never said who),
 * `409 change_request_open` (one waits already).
 */
export function requestSupplierProfileChange(
  form: FormData,
): Promise<ApiEnvelope<SupplierChangeRequest>> {
  return supplierApiEnvelope<SupplierChangeRequest>('change-requests/profile', {
    method: 'POST',
    body: form,
  })
}

/**
 * Sends a code to the NEW number (5 a minute), as the sign-in does: `422 same_phone`,
 * `422 change_not_possible`, `409 change_request_open`. Asking again resends it.
 */
export function requestSupplierPhoneChange(phone: string): Promise<OtpChallenge> {
  return supplierApi<OtpChallenge>('change-requests/phone', { method: 'POST', body: { phone } })
}

/**
 * Opens the phone request once the code is right (a wrong or expired one is refused as at the
 * sign-in). After the admin approves it, every session of the supplier ends and it signs in with
 * the new number.
 */
export function verifySupplierPhoneChange(
  otpToken: string,
  code: string,
): Promise<ApiEnvelope<SupplierChangeRequest>> {
  return supplierApiEnvelope<SupplierChangeRequest>('change-requests/phone/verify', {
    method: 'POST',
    body: { otp_token: otpToken, code },
  })
}

/** The supplier's requests, 20 a page, newest first unless asked otherwise. */
export function fetchSupplierChangeRequests(
  page = 1,
  sort: 'newest' | 'oldest' = 'newest',
): Promise<SupplierChangeRequestPage> {
  return supplierApi<SupplierChangeRequestPage>('change-requests', { query: { page, sort } })
}

/** Withdraws a waiting request: `409 not_cancellable` once the admin has decided. */
export function cancelSupplierChangeRequest(
  id: number,
): Promise<ApiEnvelope<SupplierChangeRequest>> {
  return supplierApiEnvelope<SupplierChangeRequest>(`change-requests/${id}`, { method: 'DELETE' })
}
