<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import OrderRequestCard from '@/components/orders/OrderRequestCard.vue'
import OrdersToolbar from '@/components/orders/OrdersToolbar.vue'
import ReturnPolicyDialog from '@/components/orders/ReturnPolicyDialog.vue'
import type { OrderRequest } from '@/components/orders/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { useOrderInvoice } from '@/composables/useOrderInvoice'
import { awaitsPayment, collectOrders, orderOf, toOrderRequest } from '@/services/api/orders'
import { fetchPaymentIssue } from '@/services/api/payments'
import { mapWithLimit } from '@/services/api/types'

/**
 * The trader's orders (Figma 653:15290): open ones under «الطلبات الحالية», closed ones under
 * «الطلبات المنتهية», newest first, each with its items per supplier («المورد N»). More are read
 * on demand.
 */
const ORDERS_PER_LOAD = 10

const { t, locale } = useI18n()
const route = useRoute()
const errorMessage = useApiErrorMessage()
const { formatDate, formatDeadline } = useDateTime()
const invoice = useOrderInvoice()

type ListTab = 'current' | 'previous'

const tab = computed<ListTab>(() => (route.query.tab === 'previous' ? 'previous' : 'current'))
const loaded = ref<OrderRequest[]>([])
const nextPage = ref<number | null>(1)
const isLoading = ref(true)
const error = ref('')
const search = ref('')
const isPolicyOpen = ref(false)

const orders = computed(() => {
  const term = search.value.trim().toUpperCase()
  return term ? loaded.value.filter((order) => order.number.includes(term)) : loaded.value
})

let generation = 0

async function loadMore(): Promise<void> {
  if (nextPage.value === null) {
    return
  }
  const current = ++generation
  const wantedStatus = tab.value === 'current' ? 'open' : 'closed'
  isLoading.value = true
  error.value = ''
  try {
    const { entries, nextPage: next } = await collectOrders(
      nextPage.value,
      ORDERS_PER_LOAD,
      (entry) => entry.status === wantedStatus,
      wantedStatus,
    )
    const details = await mapWithLimit(entries, 5, async (entry) => {
      const order = await orderOf(entry)
      // Only orders with items in a payment can show a rejected receipt or a short transfer.
      const issue = awaitsPayment(order) ? await fetchPaymentIssue(order.reference) : null
      return toOrderRequest(order, formatDate, formatDeadline, issue)
    })
    if (current !== generation) {
      return
    }
    loaded.value = [...loaded.value, ...details]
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
watch(tab, reload)
/** Statuses and supplier labels come back in the request's language only. */
watch(locale, reload)
</script>

<template>
  <PageHero
    :title="t(`orders.titles.${tab}`)"
    :breadcrumbs="[
      { label: t('orders.home'), to: { name: 'home' } },
      { label: t('orders.orders') },
    ]"
  />
  <div class="page-container mt-12 flex flex-col gap-6">
    <OrdersToolbar v-model:search="search" :active="tab" />
    <p
      v-if="error || invoice.error.value"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error || invoice.error.value }}
    </p>
    <ul v-if="orders.length" class="flex flex-col gap-6">
      <li v-for="order in orders" :key="order.id">
        <OrderRequestCard
          :order="order"
          :invoice-loading="invoice.loadingFor.value === order.id"
          @invoice="invoice.open(order.id)"
          @show-policy="isPolicyOpen = true"
        />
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
      {{ t('orders.empty') }}
    </p>
    <div v-if="nextPage !== null && (orders.length || error)" class="flex justify-center">
      <BaseButton variant="outline" :loading="isLoading" @click="loadMore">
        {{ error ? t('shop.payment.retry') : t('orders.loadMore') }}
      </BaseButton>
    </div>
  </div>

  <ReturnPolicyDialog v-model:open="isPolicyOpen" />
</template>
