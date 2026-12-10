<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import FileDownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-rounded.svg'
import CartCheckIcon from '@/assets/icons/shopping-cart-check-out-01--duotone-rounded.svg'
import WalletIcon from '@/assets/icons/wallet-02--duotone-rounded.svg'
import DateFilter from '@/components/billing/DateFilter.vue'
import InstallmentsTable from '@/components/billing/InstallmentsTable.vue'
import StatCard from '@/components/billing/StatCard.vue'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import PageHero from '@/components/layout/PageHero.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { riyadhDay, useDateTime } from '@/composables/useDateTime'
import { amount, mapWithLimit } from '@/services/api/types'
import {
  VOUCHER_STATUSES,
  fetchVoucherExport,
  fetchVouchers,
  toVoucherRow,
  withCustomer,
  type VoucherFilters,
  type VoucherRow,
  type VoucherStatus,
} from '@/services/api/vouchers'
import { fetchWallet } from '@/services/api/wallet'

/**
 * «قسائم الشراء» (spec 013 §2.4): the trader's vouchers, newest first, 20 a page, with the
 * customer on each row (a server without C-287 has it in the details only: read five at a time).
 * The search, the state and the days ask the API; «تحميل اكسيل» downloads its CSV of the same
 * filters.
 */
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate } = useDateTime()
const SEARCH_DELAY = 300

const query = ref('')
/** The search sent: the box's text once typing stops. */
const search = ref('')
const status = ref<VoucherStatus | null>(null)
const startDate = ref('')
const endDate = ref('')
const page = ref(1)
const lastPage = ref(1)
const total = ref(0)
const rows = ref<VoucherRow[]>([])
const balance = ref<number | null>(null)
const totalSales = ref<number | null>(null)
const isLoading = ref(true)
const error = ref('')
const isExporting = ref(false)
const exportError = ref('')
/** Set once mounted: a pre-rendered page would keep the build day as the limit. */
const today = ref<string>()

const filters = computed<VoucherFilters>(() => ({
  status: status.value,
  search: search.value,
  from: startDate.value,
  to: endDate.value,
}))
const isFiltered = computed(() => Object.values(filters.value).some(Boolean))

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { vouchers, summary, meta } = await fetchVouchers(page.value, filters.value)
    const detailed = await mapWithLimit(vouchers, 5, withCustomer)
    if (current !== generation) {
      return
    }
    rows.value = detailed.map((entry) => toVoucherRow(entry, formatDate))
    lastPage.value = meta.last_page
    total.value = meta.total
    totalSales.value = summary ? amount(summary.total_sales) : null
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

async function loadBalance(): Promise<void> {
  try {
    balance.value = amount((await fetchWallet(1)).balance)
  } catch {
    // The card keeps its dash; the list says what failed.
  }
}

onMounted(() => {
  today.value = riyadhDay()
  void load()
  void loadBalance()
})
watch(page, load)
/** Other filters start again from the first page; the page watcher loads it. */
watch([status, search, startDate, endDate], () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(query, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    search.value = value.trim()
  }, SEARCH_DELAY)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

/** The server's CSV of the filters (every voucher they keep, not this page only). */
async function downloadExcel(): Promise<void> {
  if (isExporting.value) {
    return
  }
  isExporting.value = true
  exportError.value = ''
  try {
    const url = URL.createObjectURL(await fetchVoucherExport(filters.value))
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `vouchers_${riyadhDay().replaceAll('-', '')}.csv`,
    })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  } catch (caught) {
    exportError.value = errorMessage(caught)
  } finally {
    isExporting.value = false
  }
}

const statusOptions = computed(() =>
  VOUCHER_STATUSES.map((value) => ({ value, label: t(`billing.installmentStatus.${value}`) })),
)
</script>

<template>
  <PageHero
    :title="t('billing.vouchers')"
    :breadcrumbs="[
      { label: t('nav.home'), to: { name: 'home' } },
      { label: t('billing.vouchers') },
    ]"
  />

  <div class="page-container flex flex-col gap-10 pt-10">
    <section class="grid grid-cols-1 gap-6 md:grid-cols-2" :aria-label="t('billing.summary')">
      <StatCard size="lg" :label="t('billing.currentBalance')" :icon="WalletIcon">
        <PriceTag
          v-if="balance !== null"
          :amount="balance"
          class="text-primary [&_svg]:text-secondary"
        />
        <span v-else class="text-placeholder" aria-hidden="true">—</span>
      </StatCard>
      <StatCard
        size="lg"
        :label="t('billing.totalSales')"
        :icon="CartCheckIcon"
        icon-color="text-orange"
      >
        <PriceTag
          v-if="totalSales !== null"
          :amount="totalSales"
          class="text-primary [&_svg]:text-secondary"
        />
        <span v-else class="text-placeholder" aria-hidden="true">—</span>
      </StatCard>
    </section>

    <section class="flex flex-col gap-6" aria-labelledby="installments-heading">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h2 id="installments-heading" class="text-h2 text-ink">
          {{ t('billing.installmentRequests') }}
        </h2>
        <BaseButton :to="{ name: 'voucher-create' }">
          <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
          {{ t('billing.createPurchaseVoucher') }}
        </BaseButton>
      </div>

      <div class="flex flex-col gap-4">
        <div
          class="grid grid-cols-1 items-center gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,245px))_auto]"
        >
          <TextField
            v-model="query"
            type="search"
            :placeholder="t('billing.filters.search')"
            sample-placeholder
            :icon="SearchIcon"
            maxlength="100"
          />
          <SelectField
            v-model="status"
            :options="statusOptions"
            :placeholder="t('billing.filters.status')"
            sample-placeholder
          />
          <DateFilter
            v-model="startDate"
            :label="t('billing.filters.startDate')"
            :max="endDate || today"
          />
          <DateFilter
            v-model="endDate"
            :label="t('billing.filters.endDate')"
            :min="startDate || undefined"
            :max="today"
          />
          <BaseButton
            variant="soft"
            class="lg:ms-auto"
            :disabled="!total"
            :loading="isExporting"
            @click="downloadExcel"
          >
            <template #icon><FileDownloadIcon class="size-5" aria-hidden="true" /></template>
            {{ t('billing.downloadExcel') }}
          </BaseButton>
        </div>

        <p
          v-if="exportError"
          class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
          role="alert"
        >
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ exportError }}
        </p>
        <div
          v-if="error"
          class="flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center"
          role="alert"
        >
          <p class="flex items-center gap-2 text-body-md text-ink">
            <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
            {{ error }}
          </p>
          <BaseButton variant="outline" @click="load">{{ t('shop.payment.retry') }}</BaseButton>
        </div>
        <p
          v-else-if="isLoading && !rows.length"
          class="rounded-3xl bg-white p-8 text-center text-body-md text-secondary"
          role="status"
        >
          {{ t('billing.vouchersLoading') }}
        </p>
        <InstallmentsTable v-else-if="rows.length" :requests="rows">
          <template v-if="lastPage > 1" #footer>
            <BasePagination v-model="page" :total="lastPage" />
          </template>
        </InstallmentsTable>
        <p v-else class="rounded-3xl bg-white p-8 text-center text-body-md text-secondary">
          {{ isFiltered ? t('billing.noResults') : t('billing.vouchersEmpty') }}
        </p>
      </div>

      <!-- Below xl the list is cards with no white card around them, so the pagination follows it. -->
      <div v-if="lastPage > 1" class="max-w-full self-center overflow-x-auto pb-1 xl:hidden">
        <BasePagination v-model="page" :total="lastPage" />
      </div>
    </section>
  </div>
</template>
