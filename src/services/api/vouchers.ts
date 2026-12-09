import { api, apiBlob, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import { amount, type PageMeta } from '@/services/api/types'

/**
 * Installment vouchers (spec 013): the trader asks once to have installments enabled, then sends
 * a customer a Tabby or Tamara link for an invoice. Money is riyals as text («1040.00»).
 */

export type InstallmentProvider = 'tabby' | 'tamara'

export type InstallmentsStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'revoked'

export interface Installments {
  status: InstallmentsStatus
  /** The admin's reason for a rejection or a revocation. */
  reason: string | null
  decided_at: string | null
  /** After a rejection or a revocation: from when the trader may ask again. */
  can_request_at: string | null
}

export function fetchInstallments(): Promise<Installments> {
  return api<Installments>('installments')
}

/** `201` with the status `pending`. `422` `installment_already_enabled`, `…_pending`, `…_retry_later`. */
export function requestInstallments(): Promise<ApiEnvelope<Installments>> {
  return apiEnvelope<Installments>('installments/requests', { method: 'POST' })
}

/** Whether the trader may ask now: never asked, or the wait after a refusal is over. */
export function canRequestInstallments(state: Installments, now: Date = new Date()): boolean {
  if (state.status === 'none') {
    return true
  }
  if (state.status !== 'rejected' && state.status !== 'revoked') {
    return false
  }
  return !state.can_request_at || new Date(state.can_request_at).getTime() <= now.getTime()
}

/** What the customer pays for an amount on a gateway; `min`/`max` bound `total`, `null` = none. */
export interface VoucherQuote {
  provider: InstallmentProvider
  amount: string
  fee_bps: number
  fee: string
  total: string
  min: string | null
  max: string | null
  within_limits: boolean
}

/** Writes nothing. `403` `installments_not_enabled`, `422` `provider_unavailable`. */
export function quoteVoucher(provider: InstallmentProvider, amount: string): Promise<VoucherQuote> {
  return api<VoucherQuote>('vouchers/quote', { method: 'POST', body: { provider, amount } })
}

export type VoucherStatus =
  | 'awaiting_customer'
  | 'paid'
  | 'rejected'
  | 'expired'
  | 'cancelled'
  | 'settled'
  | 'refunded'

export const VOUCHER_STATUSES: readonly VoucherStatus[] = [
  'awaiting_customer',
  'paid',
  'settled',
  'rejected',
  'expired',
  'cancelled',
  'refunded',
]

/** A row of `GET vouchers`. */
export interface VoucherListEntry {
  reference: string
  status: VoucherStatus
  status_label: string
  provider: InstallmentProvider
  provider_label: string
  amount: string
  total: string
  link_expires_at: string
  created_at: string
  /** In the list since C-287; a server without it has them in the details only. */
  customer_name?: string
  customer_phone?: string
  note?: string | null
}

export interface Voucher extends VoucherListEntry {
  fee_bps: number
  fee: string
  customer_name: string
  customer_phone: string
  invoice_number: string | null
  note: string | null
}

/** «اجمالي المبيعات»: what customers paid, less refunds, without the fees. Filters leave it as is. */
export interface VoucherTotals {
  total_sales: string
}

export interface VoucherPage {
  vouchers: VoucherListEntry[]
  summary?: VoucherTotals
  meta: PageMeta
}

/**
 * The list's filters (spec 013 §2.4), each optional: one state; `search` (up to 100 characters) in
 * the reference, the customer's name or mobile; `from`/`to` Riyadh days, `Y-m-d`, both included.
 */
export interface VoucherFilters {
  status?: VoucherStatus | null
  search?: string
  from?: string
  to?: string
}

function filterQuery(filters: VoucherFilters): Record<string, string> {
  const search = filters.search?.trim().slice(0, 100)
  return Object.fromEntries(
    Object.entries({ ...filters, search }).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
    ),
  )
}

/** 20 a page, newest first. `422` on a bad filter (`to` before `from`), under `data.0.<field>`. */
export function fetchVouchers(page = 1, filters: VoucherFilters = {}): Promise<VoucherPage> {
  return api<VoucherPage>('vouchers', { query: { ...filterQuery(filters), page } })
}

/**
 * Every voucher the filters keep, as a CSV file (UTF-8 with a BOM, for Excel), its columns in the
 * request's language (spec 013 §2.4.1). Read with the token; 10 a minute (`429` after).
 */
export function fetchVoucherExport(filters: VoucherFilters = {}): Promise<Blob> {
  const query = new URLSearchParams(filterQuery(filters)).toString()
  return apiBlob(query ? `vouchers/export?${query}` : 'vouchers/export')
}

export function fetchVoucher(reference: string): Promise<Voucher> {
  return api<Voucher>(`vouchers/${encodeURIComponent(reference)}`)
}

/** A list row with its customer: the row itself when the server sends them, else its details. */
export function withCustomer(entry: VoucherListEntry): Promise<VoucherListEntry> {
  return entry.customer_name === undefined ? fetchVoucher(entry.reference) : Promise.resolve(entry)
}

/** A line of «طلبات التقسيط» (Figma 490:8428). */
export interface VoucherRow {
  reference: string
  provider: InstallmentProvider
  customerName: string
  /** Local, as the design shows it: `0551234567`. */
  phone: string
  amount: number
  date: string
  note: string | null
  status: VoucherStatus
}

export function toVoucherRow(
  entry: VoucherListEntry,
  formatDate: (value: string) => string,
): VoucherRow {
  const note = entry.note?.trim()
  return {
    reference: entry.reference,
    provider: entry.provider,
    customerName: entry.customer_name ?? '',
    phone: (entry.customer_phone ?? '').replace(/^\+966/, '0'),
    amount: amount(entry.amount),
    date: formatDate(entry.created_at),
    note: note || null,
    status: entry.status,
  }
}

export interface NewVoucher {
  provider: InstallmentProvider
  amount: string
  customerName: string
  /** As typed: the API takes 05…, 5…, 9665… or +9665… and stores +9665XXXXXXXX. */
  customerPhone: string
  note: string
}

/**
 * Sends the customer the payment link. `201`: `awaiting_customer`, or `cancelled` when it was
 * cancelled before the link went out (the message says so). Errors: field errors on
 * `customer_name`, `customer_phone`, `amount`, `note`; `403` `installments_not_enabled`; `422`
 * `provider_unavailable`, `amount_out_of_limits`, `too_many_open_vouchers`; `503`
 * `gateway_unavailable` (it was cancelled).
 */
export function createVoucher(voucher: NewVoucher): Promise<ApiEnvelope<Voucher>> {
  const note = voucher.note.trim()
  return apiEnvelope<Voucher>('vouchers', {
    method: 'POST',
    body: {
      provider: voucher.provider,
      amount: voucher.amount,
      customer_name: voucher.customerName.trim(),
      customer_phone: voucher.customerPhone,
      ...(note ? { note } : {}),
    },
  })
}
