<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import FileIcon from '@/assets/icons/file-02--duotone-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import WalletIcon from '@/assets/icons/wallet-02--duotone-rounded.svg'
import PaymentCard from '@/components/billing/PaymentCard.vue'
import StatCard from '@/components/billing/StatCard.vue'
import type { PaymentRow } from '@/components/billing/types'
import PageHero from '@/components/layout/PageHero.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { fetchPayments, toPaymentRow, type PaymentTotals } from '@/services/api/payments'
import { amount } from '@/services/api/types'

/**
 * «المدفوعات» (spec 023 §8): every payment of the trader, newest first, 20 a page. The three cards
 * on top cover all of them; the search asks the API for part of an order number.
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate } = useDateTime()

/** How long the search waits for typing to stop before it asks the API. */
const SEARCH_DELAY = 300

const query = ref('')
/** The term of the list shown, so an empty page can say «no results» rather than «no payments». */
const searched = ref('')
const page = ref(1)
const lastPage = ref(1)
const rows = ref<PaymentRow[]>([])
const totals = ref<PaymentTotals | null>(null)
const isLoading = ref(true)
const error = ref('')

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  const term = query.value
  isLoading.value = true
  error.value = ''
  try {
    const { payments, summary, meta } = await fetchPayments(page.value, term)
    if (current !== generation) {
      return
    }
    rows.value = payments.map((entry) => toPaymentRow(entry, formatDate))
    totals.value = summary
    lastPage.value = meta.last_page
    searched.value = term.trim()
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

let searchTimer: ReturnType<typeof setTimeout> | undefined

/** A new term starts again from the first page; the page watcher loads it. */
function search(): void {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
}

onMounted(load)
watch(page, load)
watch(query, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(search, SEARCH_DELAY)
})
/** Status labels come back in the request's language only. */
watch(locale, load)
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<template>
  <PageHero
    :title="t('billing.payments')"
    :breadcrumbs="[
      { label: t('nav.home'), to: { name: 'home' } },
      { label: t('billing.payments') },
    ]"
  />

  <div
    class="page-container flex flex-col items-center gap-12 pt-12 pb-[73px] xl:w-[1208px] xl:max-w-none"
  >
    <section
      class="grid w-full grid-cols-1 gap-6 sm:grid-cols-3"
      :aria-label="t('billing.summary')"
    >
      <StatCard :label="t('billing.totalPaid')" :icon="WalletIcon">
        <PriceTag
          v-if="totals"
          :amount="amount(totals.total_paid)"
          class="text-ink [&_svg]:text-secondary"
        />
        <span v-else class="text-placeholder" aria-hidden="true">—</span>
      </StatCard>
      <StatCard :label="t('billing.pendingAmount')" :icon="ClockIcon">
        <PriceTag
          v-if="totals"
          :amount="amount(totals.pending_amount)"
          class="text-error [&_svg]:text-secondary"
        />
        <span v-else class="text-placeholder" aria-hidden="true">—</span>
      </StatCard>
      <StatCard :label="t('billing.totalInvoices')" :icon="FileIcon">
        <span v-if="totals" class="text-ink tabular-nums">{{ totals.paid_payments_count }}</span>
        <span v-else class="text-placeholder" aria-hidden="true">—</span>
      </StatCard>
    </section>

    <section class="flex w-full flex-col gap-8" aria-labelledby="payments-history">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="payments-history" class="text-h3 text-ink">{{ t('billing.paymentsHistory') }}</h2>
        <label
          class="flex h-[41px] w-full items-center gap-2 rounded-lg border-[0.5px] border-line bg-white p-2 focus-within:border-accent sm:w-[486px]"
        >
          <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
          <span class="sr-only">{{ t('billing.searchOrder') }}</span>
          <input
            v-model="query"
            type="search"
            :placeholder="t('billing.searchOrder')"
            class="min-w-0 flex-1 bg-transparent text-body-md outline-none placeholder:text-placeholder"
          />
        </label>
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
        {{ t('billing.loading') }}
      </p>
      <ul v-else-if="rows.length" class="flex flex-col gap-6">
        <li v-for="payment in rows" :key="payment.id">
          <PaymentCard :payment="payment" />
        </li>
      </ul>
      <p v-else class="rounded-3xl bg-white p-8 text-center text-body-md text-secondary">
        {{ searched ? t('billing.noResults') : t('billing.empty') }}
      </p>
    </section>

    <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" />
  </div>
</template>
