import type { SupplierInvoice } from '@/mocks/dashboard-finance'

/**
 * «تحميل»: the invoice lives on the accounting system, so it opens that page in a new tab, where it
 * can be downloaded. Nothing happens until the invoice is issued and has a page.
 */
export function downloadInvoice(invoice: SupplierInvoice): void {
  if (invoice.url) {
    window.open(invoice.url, '_blank', 'noopener,noreferrer')
  }
}
