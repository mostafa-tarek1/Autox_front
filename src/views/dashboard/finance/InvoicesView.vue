<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import { downloadInvoice } from '@/components/dashboard/finance/downloadInvoice'
import {
  FINANCE_API_SORT,
  invoiceRow,
  type FinanceSort,
  type SupplierInvoiceRow,
} from '@/components/dashboard/finance/financeRows'
import FinanceSortMenu from '@/components/dashboard/finance/FinanceSortMenu.vue'
import InvoicesTable from '@/components/dashboard/finance/InvoicesTable.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { fetchSupplierInvoices, type SupplierInvoicePage } from '@/services/api/supplier/invoices'

/**
 * Supplier invoices (Figma 879:14858; spec 010 §2, 025 §11): the self-billed invoices, 20 per
 * page, newest first, with the trader's organization and the day each was made. "عرض" opens the
 * invoice page (1319:14277); «تحميل» opens the document once issued. The sort menu asks the API
 * for another order, from page 1.
 */
const { t, locale } = useI18n()
const router = useRouter()
const errorMessage = useApiErrorMessage()

const sort = ref<FinanceSort | null>(null)
const page = ref(1)
const result = ref<SupplierInvoicePage | null>(null)
const isLoading = ref(true)
const error = ref('')
const opening = ref<string | null>(null)

const totalPages = computed(() => Math.max(1, result.value?.meta.last_page ?? 1))
const rows = computed(() => (result.value?.invoices ?? []).map(invoiceRow))

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const next = await fetchSupplierInvoices(
      page.value,
      sort.value ? FINANCE_API_SORT[sort.value] : undefined,
    )
    if (current === generation) {
      result.value = next
    }
  } catch (caught) {
    if (current === generation) {
      error.value = errorMessage(caught)
    }
  } finally {
    if (current === generation) {
      isLoading.value = false
    }
  }
}

onMounted(load)
watch(page, load)
/** Status labels come back in the request's language only. */
watch(locale, load)
/** The API orders the whole list: another order starts again from page 1. */
watch(sort, () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})

function view(invoice: SupplierInvoiceRow): void {
  void router.push({ name: 'dashboard-invoice', params: { id: invoice.id } })
}

async function download(invoice: SupplierInvoiceRow): Promise<void> {
  if (opening.value) {
    return
  }
  opening.value = invoice.id
  error.value = ''
  try {
    await downloadInvoice(invoice.document)
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    opening.value = null
  }
}
</script>

<template>
  <section class="flex flex-col items-center gap-4" aria-labelledby="invoices-title">
    <div class="flex w-full flex-wrap items-center justify-between gap-4 sm:gap-6">
      <h2 id="invoices-title" class="flex-1 text-h3 text-ink">
        {{ t('dashboard.finance.invoices.title') }}
      </h2>
      <FinanceSortMenu v-model="sort" class="w-full sm:w-auto" />
    </div>

    <p
      v-if="error"
      class="flex w-full items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <p
      v-if="isLoading && !result"
      class="w-full rounded-2xl bg-white py-10 text-center text-body-md text-secondary"
      role="status"
    >
      {{ t('account.loading') }}
    </p>
    <InvoicesTable
      v-else
      :invoices="rows"
      :opening="opening"
      class="w-full"
      :aria-busy="isLoading"
      @view="view"
      @download="download"
    />
    <BasePagination v-model="page" :total="totalPages" />
  </section>
</template>
