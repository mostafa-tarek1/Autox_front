import {
  invoiceDocument,
  type InvoiceDocument,
  type SupplierInvoice,
} from '@/services/api/supplier/invoices'
import type {
  SupplierEntryStatus,
  SupplierListSort,
  SupplierWalletEntry,
} from '@/services/api/supplier/wallet'
import { amount } from '@/services/api/types'

/**
 * The rows of the supplier's balance and invoices tables (Figma 799:8040, 879:14858), read from
 * the API (spec 012 §2, 010 §2, 025 §10–11).
 */

export type FinanceSort = 'newest' | 'oldest' | 'amountDesc' | 'amountAsc'

/** The design's sort menu in the API's words: the server orders the whole list, from page 1. */
export const FINANCE_API_SORT: Readonly<Record<FinanceSort, SupplierListSort>> = {
  newest: 'newest',
  oldest: 'oldest',
  amountDesc: 'highest',
  amountAsc: 'lowest',
}

/** The design's names for the movements («بيع قطع غيار»…). */
export type SupplierTransactionType =
  'partsSale' | 'returns' | 'platformFee' | 'cardFee' | 'withdrawal'
/** «بالانتظار» (into the restricted balance), «مقبول» (into the available one), «تم الخصم» (out). */
export type SupplierTransactionStatus = SupplierEntryStatus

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
  /** The design's «ملاحظات», `null` for none. */
  note: string | null
  status: SupplierTransactionStatus
}

/** Where the invoice stands for the supplier: being issued, issued, or refused by the system. */
export type SupplierInvoiceStatus = 'pending' | 'issued' | 'failed'

/** The supplier's invoice for an order. */
export interface SupplierInvoiceRow {
  /** The invoice's reference (its page's address). */
  id: string
  orderNumber: string
  /** The invoice's total (its net plus VAT). */
  amount: number
  /**
   * «العميل» column of the design (Figma 879:14858): the trader's organization only, `null` when
   * the supplier has no shipment in the order.
   */
  customer: string | null
  status: SupplierInvoiceStatus
  /** When the invoice was made (what the sort orders by). */
  date: string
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
 * A ledger entry as the design's row, its status and note as the API sends them. A due moving
 * from restricted to available (`due_released`, two entries) and a withdrawal's reversal keep the
 * API's name.
 */
export function transactionRow(entry: SupplierWalletEntry): SupplierTransaction {
  return {
    id: entry.id,
    reference: entry.order_number ?? entry.withdrawal_reference,
    amount: amount(entry.amount),
    type: DESIGN_TYPES[entry.type.value] ?? null,
    typeLabel: entry.type.label,
    date: entry.created_at,
    note: entry.note,
    status: entry.status.value,
  }
}

const INVOICE_STATUSES: Readonly<
  Record<SupplierInvoice['status']['value'], SupplierInvoiceStatus>
> = { issuing: 'pending', issued: 'issued', failed: 'failed' }

export function invoiceRow(invoice: SupplierInvoice): SupplierInvoiceRow {
  return {
    id: invoice.reference,
    orderNumber: invoice.order_number ?? '',
    amount: amount(invoice.total),
    customer: invoice.customer,
    status: INVOICE_STATUSES[invoice.status.value],
    date: invoice.created_at,
    document: invoiceDocument(invoice),
  }
}
