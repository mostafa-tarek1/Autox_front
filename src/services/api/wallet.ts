import type { OtpChallenge } from '@/services/api/auth'
import { api, apiBlob, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import type { PageMeta } from '@/services/api/types'

/** SAR as a 2-decimal string (`"777.77"`); negative with `-`. */
type Sar = string

/**
 * The trader's wallet and withdrawals (specs 009 §6, 012 §1, 013 §3). Amounts are SAR strings;
 * a withdrawal leaves the balance when it is requested («محجوز» until the admin transfers it), and
 * comes back if it is rejected or cancelled. IBANs are always masked here.
 */

export type WalletEntryType =
  | 'payment'
  | 'payment_refund'
  | 'transfer_refund'
  | 'transfer_excess'
  | 'return_refund'
  | 'cancellation_refund'
  | 'withdrawal'
  | 'withdrawal_reversal'

export interface WalletEntry {
  id: number
  type: WalletEntryType | string
  type_label: string
  /** Signed: `-` debits the wallet. */
  amount: Sar
  order_reference: string | null
  note: string | null
  /**
   * A withdrawal's (or its reversal's) request as it stands now (spec 023 §14); `null` on any
   * other entry, absent on older servers.
   */
  status?: { value: 'pending' | 'executed' | 'rejected' | 'cancelled'; label: string } | null
  /** With the Riyadh offset (`2026-11-28T12:40:50+03:00`). */
  created_at: string
}

/** Riyadh days, `Y-m-d`, both included; either may be left out. */
export interface WalletPeriod {
  from?: string
  to?: string
}

function periodQuery(period: WalletPeriod): Record<string, string> {
  return Object.fromEntries(
    Object.entries(period).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
}

export interface Wallet {
  /** What can be spent or withdrawn now (can be negative). */
  balance: Sar
  /** A pending withdrawal: already out of `balance`. */
  reserved: Sar
  /** Installment vouchers paid by the customer, not yet in `balance` (spec 013). */
  incoming?: Sar
  entries: WalletEntry[]
  meta: PageMeta
}

export interface PayoutAccount {
  id?: number
  iban_masked: string
  iban_last4: string
  account_holder: string
  bank_name: string | null
}

export type WithdrawalStatus = 'pending' | 'executed' | 'rejected' | 'cancelled'

export interface Withdrawal {
  reference: string
  amount: Sar
  status: { value: WithdrawalStatus; label: string }
  payout_account: PayoutAccount
  can_cancel: boolean
  decision_reason: string | null
  transfer_reference: string | null
  /** The transfer receipt, streamed to its owner only (fetch it with the token). */
  receipt_url: string | null
  created_at: string
  decided_at: string | null
  cancelled_at: string | null
}

/** 20 entries per page, newest first. */
export function fetchWallet(page = 1, period: WalletPeriod = {}): Promise<Wallet> {
  return api<Wallet>('wallet', { query: { page, ...periodQuery(period) } })
}

/** The default approved account (masked), and the smallest amount a request takes. */
export function fetchPayoutAccount(): Promise<{
  payout_account: PayoutAccount | null
  min_withdrawal: Sar
}> {
  return api<{ payout_account: PayoutAccount | null; min_withdrawal: Sar }>(
    'withdrawals/payout-account',
  )
}

/**
 * The SMS code a withdrawal needs. Refused up front when it could not succeed:
 * `withdrawal_already_open`, `insufficient_balance`, `no_approved_iban`.
 */
export function requestWithdrawalCode(): Promise<OtpChallenge['verification']> {
  return api<OtpChallenge['verification']>('withdrawals/code', { method: 'POST' })
}

/**
 * `400 invalid_code`, `422` `withdrawal_already_open` · `below_minimum` · `insufficient_balance` ·
 * `no_approved_iban` · `bank_account_unavailable`. Without `bank_account_id` the default is used.
 */
export function requestWithdrawal(body: {
  amount: string
  bank_account_id?: number
  otp_token: string
  code: string
}): Promise<ApiEnvelope<Withdrawal>> {
  return apiEnvelope<Withdrawal>('withdrawals', { method: 'POST', body: { ...body } })
}

/** 20 per page, newest first. */
export function fetchWithdrawals(page = 1): Promise<{ withdrawals: Withdrawal[]; meta: PageMeta }> {
  return api<{ withdrawals: Withdrawal[]; meta: PageMeta }>('withdrawals', { query: { page } })
}

/** `409 withdrawal_not_pending` once the admin has decided. */
export function cancelWithdrawal(reference: string): Promise<ApiEnvelope<Withdrawal>> {
  return apiEnvelope<Withdrawal>(`withdrawals/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST',
  })
}

/**
 * Every movement of the period, newest first, as a CSV file (UTF-8 with a BOM, for Excel), its
 * columns in the request's language. Read with the token; 10 a minute (`429` after).
 */
export function fetchWalletExport(period: WalletPeriod = {}): Promise<Blob> {
  const query = new URLSearchParams(periodQuery(period)).toString()
  return apiBlob(query ? `wallet/export?${query}` : 'wallet/export')
}
