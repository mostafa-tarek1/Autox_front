<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import OrdersToolbar from '@/components/orders/OrdersToolbar.vue'
import ReturnRequestCard from '@/components/orders/ReturnRequestCard.vue'
import type { ReturnRequest } from '@/components/orders/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { collectOrders, fetchShipments, toReturnRequest } from '@/services/api/orders'
import { mapWithLimit } from '@/services/api/types'

/**
 * The trader's return requests, newest first. The API has no list of them (a gap): they are read
 * from the shipments of the orders that have paid items, a few orders at a time.
 */
const ORDERS_PER_LOAD = 10

const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const loaded = ref<Array<ReturnRequest & { createdAt: string }>>([])
const nextPage = ref<number | null>(1)
const isLoading = ref(true)
const error = ref('')
const search = ref('')

const requests = computed(() => {
  const term = search.value.trim().toUpperCase()
  return term
    ? loaded.value.filter(
        (request) => request.orderNumber.includes(term) || request.id.includes(term),
      )
    : loaded.value
})

let generation = 0

async function loadMore(): Promise<void> {
  if (nextPage.value === null) {
    return
  }
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { entries, nextPage: next } = await collectOrders(
      nextPage.value,
      ORDERS_PER_LOAD,
      (entry) => entry.paid_count > 0,
    )
    const perOrder = await mapWithLimit(entries, 5, (entry) => fetchShipments(entry.reference))
    if (current !== generation) {
      return
    }
    const found = perOrder.flatMap((shipments) =>
      shipments.items.flatMap((item) =>
        item.return_requests.map((request) => ({
          ...toReturnRequest(request, item, shipments.order_reference, formatDateTime),
          createdAt: request.created_at,
        })),
      ),
    )
    loaded.value = [...loaded.value, ...found].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )
    nextPage.value = next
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

function reload(): void {
  loaded.value = []
  nextPage.value = 1
  void loadMore()
}

onMounted(reload)
/** Statuses and reasons come back in the request's language only. */
watch(locale, reload)
</script>

<template>
  <PageHero
    :title="t('orders.titles.returns')"
    :breadcrumbs="[
      { label: t('orders.home'), to: { name: 'home' } },
      { label: t('orders.orders') },
    ]"
  />
  <div class="page-container mt-12 flex flex-col gap-6">
    <OrdersToolbar v-model:search="search" active="returns" />
    <p
      v-if="error"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <ul v-if="requests.length" class="flex flex-col gap-6">
      <li v-for="request in requests" :key="request.id">
        <ReturnRequestCard :request="request" />
      </li>
    </ul>
    <p
      v-else-if="isLoading"
      class="rounded-3xl bg-white p-10 text-center text-body-md text-secondary"
      role="status"
    >
      {{ t('orders.loading') }}
    </p>
    <p v-else-if="!error" class="rounded-3xl bg-white p-10 text-center text-body-md text-secondary">
      {{ t('returns.empty') }}
    </p>
    <div v-if="nextPage !== null && !isLoading" class="flex justify-center">
      <BaseButton variant="outline" @click="loadMore">
        {{ error ? t('shop.payment.retry') : t('orders.loadMore') }}
      </BaseButton>
    </div>
  </div>
</template>
