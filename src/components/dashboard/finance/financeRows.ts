import {
  invoiceDocument,
  type InvoiceDocument,
  type SupplierInvoice,
} from '@/services/api/supplier/invoices'
import type { SupplierWalletEntry } from '@/services/api/supplier/wallet'
import { amount } from '@/services/api/types'

/**
 * The rows of the supplier's balance and invoices tables (Figma 799:8040, 879:14858), read from
 * the API (spec 012 §2, 010 §2).
 */

export type FinanceSort = 'newest' | 'oldest' | 'amountDesc' | 'amountAsc'

/** The design's names for the movements («بيع قطع غيار»…). */
export type SupplierTransactionType =
  'partsSale' | 'returns' | 'platformFee' | 'cardFee' | 'withdrawal'
export type SupplierTransactionStatus = 'pending' | 'deducted' | 'accepted'

export interface SupplierTransaction {
  id: number
  /** The order the movement is about, or the withdrawal request's reference. */
  reference: string | null
  /** Positive = money in, negative = money out. */
  amount: number
  /** The design's name, or `null` for a movement it has none for (then `typeLabel`). */
  type: SupplierTransactionType | null
  /** The API's label (in the request's language). */
  typeLabel: string
  /** UTC instant; shown as the Riyadh day. */
  date: string
  /** The design's «ملاحظات»: the API has no note on a movement yet. */
  note: string | null
  status: SupplierTransactionStatus
}

/** Where the invoice stands for the supplier: being issued, or issued (a failure is not shown). */
export type SupplierInvoiceStatus = 'pending' | 'issued'

/** The supplier's invoice for an order. */
export interface SupplierInvoiceRow {
  /** The invoice's reference (its page's address). */
  id: string
  orderNumber: string
  /** The invoice's total (its net plus VAT). */
  amount: number
  /**
   * «العميل» column of the design (Figma 879:14858). The owner's decision C-262 keeps the trader
   * off the supplier's invoices, so the API never sends it: the column stays, empty.
   */
  customer: string | null
  status: SupplierInvoiceStatus
  /** When it was issued; `null` while it is being issued (the API sends no other date). */
  date: string | null
  document: InvoiceDocument
}

const DESIGN_TYPES: Readonly<Record<string, SupplierTransactionType>> = {
  due_recorded: 'partsSale',
  due_cancelled: 'returns',
  commission_charged: 'platformFee',
  gateway_fee_charged: 'cardFee',
  withdrawal: 'withdrawal',
}

/**
 * A ledger entry as the design's row. The design's status reads the entry's bucket: money still
 * restricted (an item not settled yet) is «بالانتظار», money taken out «تم الخصم», money in the
 * available balance «مقبول». A due moving from restricted to available (`due_released`, two
 * entries) and a withdrawal's reversal keep the API's name.
 */
export function transactionRow(entry: SupplierWalletEntry): SupplierTransaction {
  const value = amount(entry.amount)
  return {
    id: entry.id,
    reference: entry.order_number ?? entry.withdrawal_reference,
    amount: value,
    type: DESIGN_TYPES[entry.type.value] ?? null,
    typeLabel: entry.type.label,
    date: entry.created_at,
    note: null,
    status: value < 0 ? 'deducted' : entry.bucket.value === 'restricted' ? 'pending' : 'accepted',
  }
}

export function invoiceRow(invoice: SupplierInvoice): SupplierInvoiceRow {
  return {
    id: invoice.reference,
    orderNumber: invoice.order_number ?? '',
    amount: amount(invoice.total),
    customer: null,
    status: invoice.status.value === 'issued' ? 'issued' : 'pending',
    date: invoice.issued_at,
    document: invoiceDocument(invoice),
  }
}

/**
 * Sorts the rows on screen (stable; dates are ISO instants, a missing one last). The API takes no
 * order, so this orders the page that is shown only.
 */
export function sortFinanceRows<T extends { date: string | null; amount: number }>(
  rows: T[],
  sort: FinanceSort | null,
): T[] {
  if (!sort) {
    return rows
  }
  const byDate = (a: T, b: T) => {
    if (!a.date || !b.date) {
      return a.date ? -1 : b.date ? 1 : 0
    }
    return new Date(a.date).getTime() - new Date(b.date).getTime()
  }
  const compare: Record<FinanceSort, (a: T, b: T) => number> = {
    newest: (a, b) => (!a.date || !b.date ? byDate(a, b) : -byDate(a, b)),
    oldest: byDate,
    amountDesc: (a, b) => b.amount - a.amount,
    amountAsc: (a, b) => a.amount - b.amount,
  }
  return [...rows].sort(compare[sort])
}
