import { supplierApi } from '@/services/api/supplier/client'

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
}

export function fetchSupplierMe(): Promise<SupplierMe> {
  return supplierApi<SupplierMe>('me')
}
