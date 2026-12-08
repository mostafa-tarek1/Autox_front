<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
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
import { useDateTime } from '@/composables/useDateTime'
import { amount, mapWithLimit } from '@/services/api/types'
import {
  VOUCHER_STATUSES,
  fetchVouchers,
  toVoucherRow,
  withCustomer,
  type VoucherRow,
  type VoucherStatus,
} from '@/services/api/vouchers'
import { fetchWallet } from '@/services/api/wallet'

/**
 * «قسائم الشراء» (spec 013 §2.4): the trader's vouchers, newest first, 20 a page; the state filter
 * asks the API. The list has no customer, so each row reads it from its voucher's details, five at
 * a time. The search and the dates narrow the page shown.
 */
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate } = useDateTime()

const query = ref('')
const status = ref<VoucherStatus | null>(null)
const startDate = ref('')
const endDate = ref('')
const page = ref(1)
const lastPage = ref(1)
const rows = ref<VoucherRow[]>([])
const balance = ref<number | null>(null)
const totalSales = ref<number | null>(null)
const isLoading = ref(true)
const error = ref('')

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { vouchers, summary, meta } = await fetchVouchers(page.value, status.value)
    const detailed = await mapWithLimit(vouchers, 5, withCustomer)
    if (current !== generation) {
      return
    }
    rows.value = detailed.map((entry) => toVoucherRow(entry, formatDate))
    lastPage.value = meta.last_page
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
  void load()
  void loadBalance()
})
watch(page, load)
/** Another state starts again from the first page; the page watcher loads it. */
watch(status, () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})

const statusOptions = computed(() =>
  VOUCHER_STATUSES.map((value) => ({ value, label: t(`billing.installmentStatus.${value}`) })),
)

const filteredRequests = computed(() => {
  const term = query.value.trim()
  return rows.value.filter(
    (request) =>
      (!startDate.value || request.day >= startDate.value) &&
      (!endDate.value || request.day <= endDate.value) &&
      (!term ||
        request.customerName.includes(term) ||
        request.phone.includes(term) ||
        request.reference.toLowerCase().includes(term.toLowerCase())),
  )
})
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
          />
          <SelectField
            v-model="status"
            :options="statusOptions"
            :placeholder="t('billing.filters.status')"
            sample-placeholder
          />
          <DateFilter v-model="startDate" :label="t('billing.filters.startDate')" />
          <DateFilter v-model="endDate" :label="t('billing.filters.endDate')" />
          <BaseButton variant="soft" class="lg:ms-auto">
            <template #icon><FileDownloadIcon class="size-5" aria-hidden="true" /></template>
            {{ t('billing.downloadExcel') }}
          </BaseButton>
        </div>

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
        <InstallmentsTable v-else-if="filteredRequests.length" :requests="filteredRequests">
          <template v-if="lastPage > 1" #footer>
            <BasePagination v-model="page" :total="lastPage" />
          </template>
        </InstallmentsTable>
        <p v-else class="rounded-3xl bg-white p-8 text-center text-body-md text-secondary">
          {{ rows.length || status ? t('billing.noResults') : t('billing.vouchersEmpty') }}
        </p>
      </div>

      <!-- Phones: the list has no card, so the pagination follows it. -->
      <div v-if="lastPage > 1" class="max-w-full self-center overflow-x-auto pb-1 md:hidden">
        <BasePagination v-model="page" :total="lastPage" />
      </div>
    </section>
  </div>
</template>
