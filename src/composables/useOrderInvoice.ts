import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { openProtectedFile } from '@/composables/useProtectedFile'
import { ApiError } from '@/services/api/client'
import { fetchOrderInvoices, latestInvoice } from '@/services/api/orders'

/** «الفاتورة» on an order: opens its latest tax invoice (spec 010), or says there is none yet. */
export function useOrderInvoice() {
  const { t } = useI18n()
  const errorMessage = useApiErrorMessage()
  const loadingFor = ref<string | null>(null)
  const error = ref('')

  async function open(orderReference: string): Promise<void> {
    if (loadingFor.value) {
      return
    }
    loadingFor.value = orderReference
    error.value = ''
    try {
      const opened = await openProtectedFile(async () => {
        const { invoices } = await fetchOrderInvoices(orderReference)
        const invoice = latestInvoice(invoices)
        if (!invoice?.document_url) {
          return null
        }
        return invoice.document_source === 'provider'
          ? { external: invoice.document_url }
          : invoice.document_url
      })
      if (!opened) {
        error.value = t('orders.invoiceMissing')
      }
    } catch (caught) {
      // Servers before spec 023 send the accounting system's invoice as a redirect from our URL,
      // which a request carrying the token cannot follow from the browser: no answer reaches us.
      error.value =
        caught instanceof ApiError && caught.status === 0
          ? t('orders.invoiceOpenFailed')
          : errorMessage(caught)
    } finally {
      loadingFor.value = null
    }
  }

  return { open, loadingFor, error }
}
