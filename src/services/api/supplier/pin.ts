import type { OtpChallenge } from '@/services/api/auth'
import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'

/**
 * The PIN that opens the supplier's WhatsApp links, from its profile (spec 022 §5, C-258). It is
 * shown to its owner here only (never in `me` nor the sign-in reply). Choosing or changing it takes
 * an SMS code, and unlocks the links that wrong tries locked.
 */
export interface SupplierPin {
  /** `null` until the supplier picks one. */
  pin: string | null
  pin_length: number
  /**
   * Wrong PIN tries locked every WhatsApp link (they answer `423 link_locked`) until the PIN is
   * changed (spec 025 §3). `GET supplier/pin` only.
   */
  links_locked?: boolean
}

export function fetchSupplierPin(): Promise<SupplierPin> {
  return supplierApi<SupplierPin>('pin')
}

/** The SMS code that confirms the new PIN (5 a minute; `429` cooldown, `503` not sent). */
export function requestSupplierPinCode(): Promise<OtpChallenge['verification']> {
  return supplierApi<OtpChallenge['verification']>('pin/code', { method: 'POST' })
}

/** `400` for a wrong code, `422` on `pin` (exactly `pin_length` digits). */
export function saveSupplierPin(body: {
  pin: string
  otp_token: string
  code: string
}): Promise<ApiEnvelope<SupplierPin>> {
  return supplierApiEnvelope<SupplierPin>('pin', { method: 'PUT', body: { ...body } })
}
