<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { downloadInvoice } from '@/components/dashboard/finance/downloadInvoice'
import FinanceSortMenu from '@/components/dashboard/finance/FinanceSortMenu.vue'
import InvoicesTable from '@/components/dashboard/finance/InvoicesTable.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { sortFinanceRows, supplierInvoices, type FinanceSort } from '@/mocks/dashboard-finance'

/** Supplier invoices (Figma 879:14858). "عرض" opens the invoice page (1319:14277). */
const { t } = useI18n()
const router = useRouter()

const sort = ref<FinanceSort | null>(null)
const page = ref(1)
const totalPages = 20

const rows = computed(() => sortFinanceRows(supplierInvoices, sort.value))
</script>

<template>
  <section class="flex flex-col items-center gap-4" aria-labelledby="invoices-title">
    <div class="flex w-full flex-wrap items-center justify-between gap-4 sm:gap-6">
      <h2 id="invoices-title" class="flex-1 text-h3 text-ink">
        {{ t('dashboard.finance.invoices.title') }}
      </h2>
      <FinanceSortMenu v-model="sort" class="w-full sm:w-auto" />
    </div>

    <InvoicesTable
      :invoices="rows"
      class="w-full"
      @view="router.push({ name: 'dashboard-invoice', params: { id: $event.id } })"
      @download="downloadInvoice($event, t)"
    />
    <BasePagination v-model="page" :total="totalPages" />
  </section>
</template>
