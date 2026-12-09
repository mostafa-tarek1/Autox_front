<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CheckIcon from '@/assets/icons/checkmark-circle-01--duotone-rounded.svg'
import CancelIcon from '@/assets/icons/cancel-02--duotone-rounded.svg'
import CouponIcon from '@/assets/icons/coupon-01--duotone-rounded.svg'
import QuoteDetailsDrawer from '@/components/dashboard/quotes/QuoteDetailsDrawer.vue'
import QuoteSortMenu, { type QuoteSort } from '@/components/dashboard/quotes/QuoteSortMenu.vue'
import QuotesTable from '@/components/dashboard/quotes/QuotesTable.vue'
import type { SupplierQuote } from '@/components/dashboard/quotes/types'
import DashboardStatCard from '@/components/dashboard/DashboardStatCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { fetchSupplierRfq, fetchSupplierRfqs, toSupplierQuote } from '@/services/api/supplier/rfqs'

/**
 * The quotation requests the supplier was invited to price (spec 014 §2), 20 a page, newest first.
 * The API takes no sort: «الاقدم» reads the pages from the last one backwards (each reversed), so
 * the order is exact; the price sorts order the page shown only, since the list carries no price.
 * Viewing a request reads it on its own for its parts and the offer, which also fills the row's
 * price. Of the tiles, only the accepted offers have a count in the API (`won`); the others keep
 * their dash until it sends them.
 */
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const sort = ref<QuoteSort | null>(null)
const page = ref(1)
const lastPage = ref(1)
/** The page as the API sent it (newest first). */
const rows = ref<SupplierQuote[]>([])
const isLoading = ref(true)
const error = ref('')
const acceptedCount = ref<number | null>(null)

const selected = ref<SupplierQuote | null>(null)
const isDrawerOpen = ref(false)
const isDetailLoading = ref(false)
const detailError = ref('')

const quotes = computed(() => {
  const list = [...rows.value]
  switch (sort.value) {
    case 'oldest':
      return list.reverse()
    case 'priceHigh':
    case 'priceLow': {
      const sign = sort.value === 'priceHigh' ? -1 : 1
      return list.sort((a, b) => {
        if (a.offeredPrice === null || b.offeredPrice === null) {
          return a.offeredPrice === b.offeredPrice ? 0 : a.offeredPrice === null ? 1 : -1
        }
        return sign * (a.offeredPrice - b.offeredPrice)
      })
    }
    default:
      return list
  }
})

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const apiPage =
      sort.value === 'oldest' ? Math.max(1, lastPage.value - page.value + 1) : page.value
    const { rfqs, meta } = await fetchSupplierRfqs(apiPage)
    if (current !== generation) {
      return
    }
    rows.value = rfqs.map(toSupplierQuote)
    lastPage.value = Math.max(1, meta.last_page)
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

async function loadStats(): Promise<void> {
  try {
    acceptedCount.value = (await fetchSupplierRfqs(1, 'won')).meta.total
  } catch {
    // The tile keeps its dash; the list says what failed.
  }
}

onMounted(() => {
  void load()
  void loadStats()
})
watch(page, load)
/** A new order starts again from the first page; the page watcher loads it. */
watch(sort, () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})

function replace(quote: SupplierQuote): void {
  rows.value = rows.value.map((row) => (row.reference === quote.reference ? quote : row))
  if (selected.value?.reference === quote.reference) {
    selected.value = quote
  }
}

let detailRun = 0

/** The request on its own: its parts and the offer, and its state as it is now. */
async function loadDetail(): Promise<void> {
  const reference = selected.value?.reference
  if (!reference) {
    return
  }
  const run = ++detailRun
  isDetailLoading.value = true
  detailError.value = ''
  try {
    const quote = toSupplierQuote(await fetchSupplierRfq(reference))
    if (run === detailRun) {
      replace(quote)
    }
  } catch (caught) {
    if (run === detailRun) {
      detailError.value = errorMessage(caught)
    }
  } finally {
    if (run === detailRun) {
      isDetailLoading.value = false
    }
  }
}

/**
 * Every quote opens the side panel; a request still waiting for a price shows the customer's parts
 * and "اضافة عرض سعر", which leads to the pricing page (Figma "Add Offer" 1167:15633).
 */
function view(quote: SupplierQuote): void {
  selected.value = quote
  isDrawerOpen.value = true
  void loadDetail()
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6"
      :aria-label="t('dashboard.quotes.statsLabel')"
    >
      <DashboardStatCard
        :label="t('dashboard.quotes.stats.sent')"
        :value="null"
        :icon="CouponIcon"
      />
      <DashboardStatCard
        :label="t('dashboard.quotes.stats.accepted')"
        :value="acceptedCount"
        :icon="CheckIcon"
      />
      <DashboardStatCard
        :label="t('dashboard.quotes.stats.rejected')"
        :value="null"
        :icon="CancelIcon"
        icon-class="text-orange"
        class="col-span-2 sm:col-span-1"
      />
    </section>

    <section class="flex flex-col items-center gap-4" aria-labelledby="dashboard-quotes-title">
      <header class="flex w-full flex-wrap items-center justify-between gap-4">
        <h2 id="dashboard-quotes-title" class="text-h3 text-ink">
          {{ t('dashboard.quotes.listTitle') }}
        </h2>
        <QuoteSortMenu v-model="sort" class="w-full sm:w-auto" />
      </header>

      <div class="w-full rounded-2xl bg-white p-2">
        <div v-if="error" class="flex flex-col items-center gap-4 p-8 text-center" role="alert">
          <p class="flex items-center gap-2 text-body-md text-ink">
            <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
            {{ error }}
          </p>
          <BaseButton variant="outline" :loading="isLoading" @click="load">
            {{ t('dashboard.quotes.retry') }}
          </BaseButton>
        </div>
        <p
          v-else-if="isLoading && !rows.length"
          class="p-8 text-center text-body-md text-secondary"
          role="status"
        >
          {{ t('dashboard.quotes.loading') }}
        </p>
        <QuotesTable v-else :quotes="quotes" @view="view" />
      </div>

      <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" />
    </section>

    <QuoteDetailsDrawer
      v-model:open="isDrawerOpen"
      :quote="selected"
      :loading="isDetailLoading"
      :error="detailError"
      @retry="loadDetail"
    />
  </div>
</template>
