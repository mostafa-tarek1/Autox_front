<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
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
import {
  fetchSupplierRfq,
  fetchSupplierRfqs,
  fetchSupplierRfqStats,
  toSupplierQuote,
  type SupplierRfqSort,
  type SupplierRfqStats,
} from '@/services/api/supplier/rfqs'

/**
 * The quotation requests the supplier was invited to price (spec 014 §2, 025 §9), 20 a page,
 * newest first until the supplier picks an order, which the API applies from the first page. Each
 * row carries its invitation date and the offer before VAT; viewing a request reads it on its own
 * for its parts. The tiles are the API's counts (`supplier/rfqs/stats`).
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()

/** The sort menu's choices as the API names them. */
const API_SORT: Readonly<Record<QuoteSort, SupplierRfqSort>> = {
  newest: 'newest',
  oldest: 'oldest',
  priceHigh: 'highest',
  priceLow: 'lowest',
}

const sort = ref<QuoteSort | null>(null)
const page = ref(1)
const lastPage = ref(1)
/** The page as the API sent it, in the order asked for. */
const quotes = ref<SupplierQuote[]>([])
const isLoading = ref(true)
const error = ref('')
/** `null` until the API sends them (or when it fails): the tiles keep their dash. */
const stats = ref<SupplierRfqStats | null>(null)

const selected = ref<SupplierQuote | null>(null)
const isDrawerOpen = ref(false)
const isDetailLoading = ref(false)
const detailError = ref('')

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { rfqs, meta } = await fetchSupplierRfqs(page.value, {
      sort: sort.value ? API_SORT[sort.value] : null,
    })
    if (current !== generation) {
      return
    }
    quotes.value = rfqs.map(toSupplierQuote)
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
    stats.value = await fetchSupplierRfqStats()
  } catch {
    // The tiles keep their dash; the list says what failed.
  }
}

onMounted(() => {
  void load()
  void loadStats()
})
watch(page, load)
/** A new order is the API's, from the first page; the page watcher loads it. */
watch(sort, () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})

function replace(quote: SupplierQuote): void {
  quotes.value = quotes.value.map((row) => (row.reference === quote.reference ? quote : row))
  if (selected.value?.reference === quote.reference) {
    selected.value = quote
  }
}

/** The API's labels (the parts' types) come in the UI language: read them again when it changes. */
watch(locale, () => {
  void load()
  if (isDrawerOpen.value) {
    void loadDetail()
  }
})

/** The offer was withdrawn from the side panel: its row and the tiles change with it. */
function onChanged(quote: SupplierQuote): void {
  replace(quote)
  void loadStats()
}

let detailRun = 0

/** The request on its own: its parts, and its state and offer as they are now. */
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
        :value="stats?.sent ?? null"
        :icon="CouponIcon"
      />
      <DashboardStatCard
        :label="t('dashboard.quotes.stats.accepted')"
        :value="stats?.accepted ?? null"
        :icon="CheckIcon"
      />
      <DashboardStatCard
        :label="t('dashboard.quotes.stats.rejected')"
        :value="stats?.rejected ?? null"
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
          v-else-if="isLoading && !quotes.length"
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
      @changed="onChanged"
    />
  </div>
</template>
