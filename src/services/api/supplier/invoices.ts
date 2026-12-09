import { supplierApi } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/**
 * The supplier's self-billed invoices (spec 010 §2, 023 §5): what AutoX pays it for an order's
 * settled items, in the supplier's name. Never the trader's data or prices. Read only.
 */
export interface SupplierInvoice {
  reference: string
  /** The accounting system's number, once issued. */
  number: string | null
  /** A failed issue reads «قيد الإصدار» too: the supplier never sees it failed. */
  status: { value: 'issuing' | 'issued'; label: string }
  issued_at: string | null
  order_number: string | null
  subtotal: string
  vat: string
  total: string
  vat_exempt: boolean
  /**
   * `provider`: the accounting system's own page, opened as is (no token). `file`: a PDF the admin
   * attached, served under `supplier/invoices/{reference}/document` with the token. `null`: none.
   */
  document_url: string | null
  document_source?: 'provider' | 'file' | null
}

export interface SupplierInvoicePage {
  invoices: SupplierInvoice[]
  meta: PageMeta
}

/** Invoices seen in a list, by reference: the invoice page has no endpoint of its own. */
const seen = new Map<string, { invoice: SupplierInvoice; page: number }>()

/** 20 per page, newest first. */
export async function fetchSupplierInvoices(page = 1): Promise<SupplierInvoicePage> {
  const result = await supplierApi<SupplierInvoicePage>('invoices', { query: { page } })
  for (const invoice of result.invoices) {
    seen.set(invoice.reference, { invoice, page })
  }
  return result
}

/** The page of the list an invoice was last seen on (the invoice page asks that one first). */
export function seenOnPage(reference: string): number | undefined {
  return seen.get(reference)?.page
}

/** How many pages the invoice page reads at most to find an invoice it was not handed. */
export const INVOICE_LOOKUP_PAGES = 5

/**
 * One invoice. There is no `GET supplier/invoices/{reference}`: it is read from the list, on the
 * page it was seen on (`page`), else from the first pages, newest first, up to
 * {@link INVOICE_LOOKUP_PAGES} of them. `null` when not found there.
 */
export async function findSupplierInvoice(
  reference: string,
  page?: number,
): Promise<SupplierInvoice | null> {
  const tried = new Set<number>()
  const lookIn = async (target: number) => {
    tried.add(target)
    const result = await fetchSupplierInvoices(target)
    return {
      found: result.invoices.find((invoice) => invoice.reference === reference) ?? null,
      lastPage: result.meta.last_page,
    }
  }
  let lastPage = INVOICE_LOOKUP_PAGES
  if (page && page > 0) {
    const first = await lookIn(page)
    if (first.found) {
      return first.found
    }
    lastPage = first.lastPage
  }
  for (let next = 1; next <= Math.min(lastPage, INVOICE_LOOKUP_PAGES); next++) {
    if (tried.has(next)) {
      continue
    }
    const result = await lookIn(next)
    if (result.found) {
      return result.found
    }
    lastPage = result.lastPage
  }
  return null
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
