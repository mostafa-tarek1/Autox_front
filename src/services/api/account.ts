import type { OtpChallenge, TraderAccount, TraderAddress } from '@/services/api/auth'
import { api, apiEnvelope, type ApiEnvelope } from '@/services/api/client'

/**
 * The trader's own account (specs 003 and 022): details, delivery addresses, change requests for
 * the company details, and the mobile number change. Every `traders/me/*` call needs an approved
 * trader (`403 account_not_approved` otherwise).
 */

export interface City {
  id: number
  name: string
}

/** Oldest first; exactly one default while there are any. `max` is a setting (10). */
export interface AddressList {
  addresses: TraderAddress[]
  max: number
}

export interface AddressBody {
  delivery_city_id: number
  address: string
}

/** Public: the active delivery cities. */
export function fetchCities(): Promise<City[]> {
  return api<City[]>('cities')
}

export function fetchAddresses(): Promise<AddressList> {
  return api<AddressList>('traders/me/addresses')
}

/** The first address becomes the default. `422` past `max`. */
export function addAddress(body: AddressBody): Promise<ApiEnvelope<AddressList>> {
  return apiEnvelope<AddressList>('traders/me/addresses', { method: 'POST', body: { ...body } })
}

export function updateAddress(id: number, body: AddressBody): Promise<ApiEnvelope<AddressList>> {
  return apiEnvelope<AddressList>(`traders/me/addresses/${id}`, {
    method: 'PUT',
    body: { ...body },
  })
}

export function setDefaultAddress(id: number): Promise<ApiEnvelope<AddressList>> {
  return apiEnvelope<AddressList>(`traders/me/addresses/${id}/default`, { method: 'POST' })
}

/** Deleting the default makes the newest one left the default. */
export function deleteAddress(id: number): Promise<ApiEnvelope<AddressList>> {
  return apiEnvelope<AddressList>(`traders/me/addresses/${id}`, { method: 'DELETE' })
}

/** Name and email only: the company details go through a change request. */
export function updateProfile(body: {
  name: string
  email: string
}): Promise<ApiEnvelope<TraderAccount>> {
  return apiEnvelope<TraderAccount>('traders/me', { method: 'PATCH', body: { ...body } })
}

/**
 * A code to the **new** number. `409 phone_taken`, `422 same_phone`, plus the usual code errors
 * (`429` cooldown or locked, `503` the SMS provider refused).
 */
export function requestPhoneChange(phone: string): Promise<OtpChallenge> {
  return api<OtpChallenge>('traders/me/change-requests/phone', {
    method: 'POST',
    body: { phone },
  })
}

/**
 * Changes the number at once and returns the account with a new `token`: every older token
 * (this device's included) now answers `401`, so the caller must keep the new one.
 */
export function verifyPhoneChange(
  otpToken: string,
  code: string,
): Promise<ApiEnvelope<TraderAccount & { token: string }>> {
  return apiEnvelope<TraderAccount & { token: string }>('traders/me/change-requests/phone/verify', {
    method: 'POST',
    body: { otp_token: otpToken, code },
  })
}

/**
 * Asks the admin to change the company details (multipart, every part optional:
 * `organization_name`, `commercial_register`, `vat_number`, `unified_number`, `national_address`,
 * `documents[<type>]`); only what differs is kept. `409 change_request_open` (one pending per
 * kind), `422 nothing_to_change`, `409 organization_registered`, `422` on a field
 * (`documents.<type>` for a file).
 */
export function requestProfileChange(form: FormData): Promise<ApiEnvelope<TraderAccount>> {
  return apiEnvelope<TraderAccount>('traders/me/change-requests/profile', {
    method: 'POST',
    body: form,
  })
}

/**
 * One document replaced, as a change request the admin reviews: `documents[<type>]` alone
 * (`commercial_register`, `vat_certificate`, `national_address`). PDF, JPEG or PNG up to the
 * registration requirements' `max_file_kb` (an admin setting, 5120 by default), else `422` on
 * `documents.<type>`. The document on file stays until the request is approved.
 */
export function requestDocumentChange(
  type: string,
  file: File,
): Promise<ApiEnvelope<TraderAccount>> {
  const form = new FormData()
  form.append(`documents[${type}]`, file)
  return requestProfileChange(form)
}

export function cancelChangeRequest(id: number): Promise<ApiEnvelope<TraderAccount>> {
  return apiEnvelope<TraderAccount>(`traders/me/change-requests/${id}`, { method: 'DELETE' })
}
