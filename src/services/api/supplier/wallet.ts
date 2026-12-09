import type { OtpChallenge } from '@/services/api/auth'
import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiBlob, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'
import type { Withdrawal } from '@/services/api/wallet'

/**
 * The supplier's wallet and withdrawals (spec 012 §2, 022 §4, 025 §10). Money is SAR as 2-decimal
 * strings, signed with `-`. What the supplier earns waits in `restricted` until its items settle,
 * then moves to `available`, which fees and withdrawals come out of (and can go negative). A
 * withdrawal goes to one of its approved bank accounts only, never to an IBAN typed in.
 */

type Sar = string

/**
 * The order every supplier list takes (spec 025 أساسيات): by date, or by amount (signed). Without
 * one a list keeps its own order (newest first); ties go newest first.
 */
export type SupplierListSort = 'newest' | 'oldest' | 'highest' | 'lowest'

export interface SupplierWallet {
  /** `restricted` + `available`: may be negative when `available` is. */
  total: Sar
  /** Dues of items not settled yet. */
  restricted: Sar
  /** Settled, less fees and withdrawals: may be negative (`"-75.50"`). */
  available: Sar
  /** The pending withdrawal, already out of `available`. */
  reserved: Sar
  /** `available` when positive, `"0.00"` while withdrawals are held or without an approved account. */
  withdrawable: Sar
  /** The admin held its withdrawals (C-190). */
  withdrawals_held: { reason: string | null; since: string | null } | null
  /** The smallest amount a withdrawal takes. */
  min_withdrawal: Sar
  has_approved_iban: boolean
}

export type SupplierEntryType =
  | 'due_recorded'
  | 'due_cancelled'
  | 'due_released'
  | 'commission_charged'
  | 'gateway_fee_charged'
  | 'withdrawal'
  | 'withdrawal_reversal'

export type SupplierBucket = 'restricted' | 'available'

/** Money into the restricted balance, into the available one, or out of either. */
export type SupplierEntryStatus = 'pending' | 'accepted' | 'deducted'

/** What narrows the ledger and its export (`422` on another value). */
export interface SupplierEntryFilter {
  bucket?: SupplierBucket
  type?: SupplierEntryType
}

export interface SupplierWalletEntry {
  id: number
  type: { value: SupplierEntryType | string; label: string }
  bucket: { value: SupplierBucket; label: string }
  /** Signed: `-` takes from the bucket. */
  amount: Sar
  /** The order an item entry is about; `null` on a withdrawal's. */
  order_number: string | null
  /** The withdrawal request a withdrawal (or its reversal) is about. */
  withdrawal_reference: string | null
  /** UTC (`2026-11-28T09:40:50.000000Z`). */
  created_at: string
  /** The design's «ملاحظات». */
  note: string | null
  status: { value: SupplierEntryStatus; label: string }
}

export interface SupplierDue {
  id: number
  order_number: string | null
  part: { number: string | null; name: string | null }
  quantity: number
  unit_net: Sar
  commission: Sar
  net: Sar
  vat: Sar
  due: Sar
  cancelled_quantity: number
  cancelled_amount: Sar
  status: { value: 'restricted' | 'released' | 'cancelled'; label: string }
  released_at: string | null
  expected_release_at: string | null
  created_at: string
}

export function fetchSupplierWallet(): Promise<SupplierWallet> {
  return supplierApi<SupplierWallet>('wallet')
}

/** 20 per page, newest first unless `sort` says otherwise; `bucket` and `type` narrow it. */
export function fetchSupplierWalletEntries(
  page = 1,
  options: SupplierEntryFilter & { sort?: SupplierListSort } = {},
): Promise<{ entries: SupplierWalletEntry[]; meta: PageMeta }> {
  return supplierApi<{ entries: SupplierWalletEntry[]; meta: PageMeta }>('wallet/entries', {
    query: { page, bucket: options.bucket, type: options.type, sort: options.sort },
  })
}

/**
 * Every movement the filter keeps, newest first, as a CSV file (UTF-8 with a BOM, for Excel), its
 * columns in the request's language. Read with the token; no `sort` nor `page` (both a `422`);
 * 10 a minute (`429` after).
 */
export function fetchSupplierWalletExport(filter: SupplierEntryFilter = {}): Promise<Blob> {
  const query = new URLSearchParams()
  if (filter.bucket) {
    query.set('bucket', filter.bucket)
  }
  if (filter.type) {
    query.set('type', filter.type)
  }
  const search = query.toString()
  return supplierApiBlob(search ? `wallet/export?${search}` : 'wallet/export')
}

/** One row per shipment item paid for, 20 per page, newest first (no screen shows them yet). */
export function fetchSupplierDues(
  page = 1,
  status?: SupplierDue['status']['value'],
): Promise<{ dues: SupplierDue[]; meta: PageMeta }> {
  return supplierApi<{ dues: SupplierDue[]; meta: PageMeta }>('wallet/dues', {
    query: status ? { page, status } : { page },
  })
}

/**
 * The SMS code a withdrawal needs (5 a minute). Refused up front when the request could not
 * succeed: `422` `withdrawal_already_open` · `no_approved_iban` · `withdrawals_held` ·
 * `insufficient_balance`; `429` cooldown; `503` the SMS could not be sent.
 */
export function requestSupplierWithdrawalCode(): Promise<OtpChallenge['verification']> {
  return supplierApi<OtpChallenge['verification']>('withdrawals/code', { method: 'POST' })
}

/**
 * `201` with the pending request. `400 invalid_code`; `422` `withdrawal_already_open` ·
 * `below_minimum` · `no_approved_iban` · `withdrawals_held` · `insufficient_balance` ·
 * `bank_account_unavailable`. Without `bank_account_id` the default account is used.
 */
export function requestSupplierWithdrawal(body: {
  amount: string
  otp_token: string
  code: string
  bank_account_id?: number
}): Promise<ApiEnvelope<Withdrawal>> {
  return supplierApiEnvelope<Withdrawal>('withdrawals', { method: 'POST', body: { ...body } })
}
