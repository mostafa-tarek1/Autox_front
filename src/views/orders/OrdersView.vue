<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import OrderCancelDialog from '@/components/orders/OrderCancelDialog.vue'
import OrderRequestCard from '@/components/orders/OrderRequestCard.vue'
import OrdersToolbar from '@/components/orders/OrdersToolbar.vue'
import ReturnPolicyDialog from '@/components/orders/ReturnPolicyDialog.vue'
import type { OrderRequest, SellerOrder } from '@/components/orders/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { useOrderInvoice } from '@/composables/useOrderInvoice'
import { ApiError } from '@/services/api/client'
import {
  awaitsPayment,
  cancelOrderItems,
  collectOrders,
  fetchOrder,
  isReference,
  orderOf,
  toOrderRequest,
  type Order,
} from '@/services/api/orders'
import { fetchPaymentIssue } from '@/services/api/payments'
import { mapWithLimit } from '@/services/api/types'

/**
 * The trader's orders (Figma 653:15290): open ones under «الطلبات الحالية», closed ones under
 * «الطلبات المنتهية», newest first, each with its items per supplier («المورد N»). More are read
 * on demand. `?order=` shows that one order on its own tab, its number in the search box: the
 * design's «تفاصيل الطلب» (there is no order page). The box searches all the trader's orders on
 * the tab (`search`, part of a number), and a whole reference typed in it is shown as `?order=`
 * shows it, on its own tab.
 */
const ORDERS_PER_LOAD = 10

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const { formatDate, formatDeadline } = useDateTime()
const invoice = useOrderInvoice()

type ListTab = 'current' | 'previous'

const tab = computed<ListTab>(() => (route.query.tab === 'previous' ? 'previous' : 'current'))
const focused = computed(() => (typeof route.query.order === 'string' ? route.query.order : ''))
const loaded = ref<OrderRequest[]>([])
const nextPage = ref<number | null>(1)
const isLoading = ref(true)
const error = ref('')
const search = ref('')
const isPolicyOpen = ref(false)
/** The order whose card opened the return policy: its shipments carry the policy's text. */
const policyOrder = ref('')

/** The number searched for: «#7KQ2 M9XH4P» is «7KQ2M9XH4P». */
const term = computed(() => search.value.replace(/[#\s]/g, '').toUpperCase())

/** An order whose items were all deleted («حذف الطلب») has nothing left to show. */
const orders = computed(() => loaded.value.filter((order) => order.sellers.length > 0))

/** What the list was last read for: the server finds the orders matching it. */
const searched = ref('')
/** How long typing must pause before the list is searched again. */
const SEARCH_DELAY_MS = 300
let searchTimer: ReturnType<typeof setTimeout> | undefined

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
      searched.value || undefined,
    )
    const details = await mapWithLimit(entries, 5, async (entry) => toRequest(await orderOf(entry)))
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

async function toRequest(order: Order) {
  // Only orders with items in a payment can show a rejected receipt or a short transfer.
  const issue = awaitsPayment(order) ? await fetchPaymentIssue(order.reference) : null
  return toOrderRequest(order, formatDate, formatDeadline, issue)
}

/** The order read for `?order=`, kept while its tab is put right. */
let focusedOrder: Order | null = null

async function loadFocused(reference: string): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  nextPage.value = null
  // A reference typed in the box stays as typed («#…»).
  if (term.value !== reference.toUpperCase()) {
    search.value = reference
  }
  try {
    const order = focusedOrder?.reference === reference ? focusedOrder : await fetchOrder(reference)
    if (current !== generation) {
      return
    }
    const wanted: ListTab = order.status === 'open' ? 'current' : 'previous'
    if (wanted !== tab.value) {
      focusedOrder = order
      void router.replace({
        query: { ...route.query, tab: wanted === 'previous' ? 'previous' : undefined },
      })
      return
    }
    focusedOrder = null
    const request = await toRequest(order)
    if (current === generation) {
      loaded.value = [request]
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

function reload(): void {
  clearTimeout(searchTimer)
  loaded.value = []
  searched.value = focused.value ? '' : term.value
  if (focused.value) {
    void loadFocused(focused.value)
    return
  }
  nextPage.value = 1
  void loadMore()
}

/** The seller block whose «حذف الطلب» is being asked or sent. */
const cancelTarget = ref<{ order: string; seller: SellerOrder; name: string } | null>(null)
const isCancelOpen = ref(false)
const isCancelling = ref(false)
const cancelError = ref('')

function askCancel(order: OrderRequest, seller: SellerOrder, name: string): void {
  cancelTarget.value = { order: order.id, seller, name }
  cancelError.value = ''
  isCancelOpen.value = true
}

/**
 * Puts the order as the server now has it in place. One that closed leaves «الطلبات الحالية»;
 * shown on its own (`?order=`), it follows its status to «الطلبات المنتهية».
 */
async function replaceOrder(order: Order): Promise<void> {
  if (order.status !== 'open' && tab.value === 'current') {
    if (focused.value) {
      focusedOrder = order
      void router.replace({ query: { ...route.query, tab: 'previous' } })
    } else {
      loaded.value = loaded.value.filter((entry) => entry.id !== order.reference)
    }
    return
  }
  const request = await toRequest(order)
  loaded.value = loaded.value.map((entry) => (entry.id === request.id ? request : entry))
}

/**
 * Cancels the seller's unpaid items, all or none. Refused (`items_not_cancellable`: one was paid
 * or put in a payment meanwhile), the order is read again and the server's message stays shown.
 */
async function confirmCancel(): Promise<void> {
  const target = cancelTarget.value
  if (!target || isCancelling.value || !target.seller.cancellable?.length) {
    return
  }
  isCancelling.value = true
  cancelError.value = ''
  try {
    const order = await cancelOrderItems(target.order, target.seller.cancellable)
    isCancelOpen.value = false
    // Cancelled either way: should the order fail to show, the list is read again.
    await replaceOrder(order).catch(reload)
  } catch (caught) {
    cancelError.value = errorMessage(caught)
    if (caught instanceof ApiError && caught.field('code') === 'items_not_cancellable') {
      await fetchOrder(target.order).then(replaceOrder, () => undefined)
    }
  } finally {
    isCancelling.value = false
  }
}

/**
 * A whole reference is read on its own (`?order=`), whatever page it is on and on its own tab;
 * typing another number leaves the one order for the list of the orders matching it, read again
 * once typing pauses.
 */
watch(term, (typed) => {
  // The number `loadFocused` put in the box.
  if (focused.value && typed === focused.value.toUpperCase()) {
    return
  }
  clearTimeout(searchTimer)
  if (isReference(typed)) {
    void router.replace({ query: { ...route.query, order: typed } })
  } else if (focused.value) {
    void router.replace({ query: { ...route.query, order: undefined } })
  } else if (typed !== searched.value) {
    searchTimer = setTimeout(reload, SEARCH_DELAY_MS)
  }
})
onBeforeUnmount(() => clearTimeout(searchTimer))

function showPolicy(order: string): void {
  policyOrder.value = order
  isPolicyOpen.value = true
}

onMounted(reload)
watch([tab, focused], reload)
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
          :cancelling-seller="isCancelling ? cancelTarget?.seller.id : undefined"
          @invoice="invoice.open(order.id)"
          @show-policy="showPolicy(order.id)"
          @cancel-seller="(seller, name) => askCancel(order, seller, name)"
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
      {{ term ? t('orders.empty') : t('orders.none') }}
    </p>
    <div v-if="nextPage !== null && (loaded.length || error)" class="flex justify-center">
      <BaseButton variant="outline" :loading="isLoading" @click="loadMore">
        {{ error ? t('shop.payment.retry') : t('orders.loadMore') }}
      </BaseButton>
    </div>
  </div>

  <ReturnPolicyDialog v-model:open="isPolicyOpen" :order="policyOrder" />
  <OrderCancelDialog
    v-model:open="isCancelOpen"
    :seller="cancelTarget?.name ?? ''"
    :loading="isCancelling"
    :error="cancelError"
    @confirm="confirmCancel"
  />
</template>
