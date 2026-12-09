import { supplierApi } from '@/services/api/supplier/client'
import type { SupplierListSort } from '@/services/api/supplier/wallet'
import type { PageMeta } from '@/services/api/types'

/**
 * The supplier's self-billed invoices (spec 010 §2, 023 §5, 025 §11): what AutoX pays it for an
 * order's settled items, in the supplier's name. Of the trader, only its organization's name. Read
 * only.
 */
export interface SupplierInvoice {
  reference: string
  /** The accounting system's number, once issued. */
  number: string | null
  /** `failed`: the accounting system refused it, and the admin follows it up. */
  status: { value: 'issuing' | 'issued' | 'failed'; label: string }
  issued_at: string | null
  order_number: string | null
  /**
   * The trader's organization, from the order's shipping details at payment; `null` when the
   * supplier has no shipment in that order.
   */
  customer: string | null
  subtotal: string
  vat: string
  total: string
  vat_exempt: boolean
  /**
   * `provider`: the accounting system's own page, opened as is (no token). `file`: a PDF the admin
   * attached, served under `supplier/invoices/{reference}/document` with the token. `null` until
   * the invoice is issued.
   */
  document_url: string | null
  document_source?: 'provider' | 'file' | null
  /** UTC: when the invoice was made (what `newest` and `oldest` order by). */
  created_at: string
}

export interface SupplierInvoicePage {
  invoices: SupplierInvoice[]
  meta: PageMeta
}

/** 20 per page, newest first unless `sort` says otherwise (`highest`/`lowest`: the total). */
export function fetchSupplierInvoices(
  page = 1,
  sort?: SupplierListSort,
): Promise<SupplierInvoicePage> {
  return supplierApi<SupplierInvoicePage>('invoices', { query: { page, sort } })
}

/** One invoice, as the list shows it. `404` for another supplier's, a trader's or a missing one. */
export function fetchSupplierInvoice(reference: string): Promise<SupplierInvoice> {
  return supplierApi<SupplierInvoice>(`invoices/${encodeURIComponent(reference)}`)
}

/** Where an invoice's document is: opened as is, read with the token, or not there yet. */
export type InvoiceDocument =
  { kind: 'external'; url: string } | { kind: 'file'; url: string } | null

export function invoiceDocument(invoice: SupplierInvoice): InvoiceDocument {
  if (!invoice.document_url) {
    return null
  }
  // A server before spec 023 sends no source: its link was always our streaming route.
  return invoice.document_source === 'provider'
    ? { kind: 'external', url: invoice.document_url }
    : { kind: 'file', url: invoice.document_url }
}
