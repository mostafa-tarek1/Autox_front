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
        return latestInvoice(invoices)?.document_url ?? null
      })
      if (!opened) {
        error.value = t('orders.invoiceMissing')
      }
    } catch (caught) {
      // An invoice the accounting system issued is a redirect to its own site, which a request
      // carrying the token cannot follow from the browser (an API gap): no answer reaches us.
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
