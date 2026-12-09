import { openProtectedFile } from '@/composables/useProtectedFile'
import type { InvoiceDocument } from '@/services/api/supplier/invoices'
import { supplierApiBlob } from '@/services/api/supplier/client'

/**
 * «تحميل»: opens the invoice in a new tab (spec 023 §5). Issued by the accounting system, it is that
 * system's own page, opened as it is; attached by the admin, it is a PDF the API streams to the
 * supplier only, read with its token. Nothing happens until there is a document (`false`).
 */
export function downloadInvoice(document: InvoiceDocument): Promise<boolean> {
  if (!document) {
    return Promise.resolve(false)
  }
  return openProtectedFile(
    async () => (document.kind === 'external' ? { external: document.url } : document.url),
    supplierApiBlob,
  )
}
