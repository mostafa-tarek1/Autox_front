<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import DashboardStats from '@/components/dashboard/DashboardStats.vue'
import ConfirmDeleteModal from '@/components/dashboard/products/ConfirmDeleteModal.vue'
import SupplierOrderDetailsDrawer from '@/components/dashboard/home/SupplierOrderDetailsDrawer.vue'
import SupplierOrdersTable from '@/components/dashboard/home/SupplierOrdersTable.vue'
import QuoteOfferResultModal from '@/components/dashboard/quotes/QuoteOfferResultModal.vue'
import {
  fromRequest,
  fromShipment,
  mergeOrders,
  readPage,
  requestDetails,
  shipmentDetails,
  type SupplierOrder,
  type SupplierOrderDetails,
  type SupplierOrderSort,
} from '@/components/dashboard/home/supplierOrders'
import { useDashboardStats } from '@/components/dashboard/home/useDashboardStats'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  cancelAvailabilityRequest,
  fetchAvailabilityRequest,
  fetchAvailabilityRequests,
  replyToAvailabilityRequest,
  type AvailabilityReplyItem,
} from '@/services/api/supplier/availability'
import { fetchOffersTotal } from '@/services/api/supplier/home'
import { fetchShipment, fetchShipments } from '@/services/api/supplier/shipments'
import type { PageMeta } from '@/services/api/types'
import { readStoredSupplierToken } from '@/stores/supplierSession'

/**
 * «الطلبات» (Figma 754:15572). The API has no single orders list: page N shows page N of the
 * availability requests (before payment, spec 008 §2) and page N of the shipments (after it,
 * 011 §2), merged by `mergeOrders` (a paid order once, in the sort's order). The search (once
 * typing stops) and the sort go to both lists (025 §6–7) and start again from the first page. A
 * supplier with no offer and no order yet gets the welcome screen.
 */
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { stats, loadStats } = useDashboardStats()
const SEARCH_DELAY = 300

const rows = ref<SupplierOrder[]>([])
/** The search box's text. */
const query = ref('')
/** The search sent: the box's text once typing stops. */
const search = ref('')
const sort = ref<SupplierOrderSort | null>(null)
const page = ref(1)
const isLoading = ref(true)
const error = ref('')
/** Each list's pages and total, from its latest reply. */
const requestsMeta = ref<PageMeta | null>(null)
const shipmentsMeta = ref<PageMeta | null>(null)

const lastPage = computed(() =>
  Math.max(requestsMeta.value?.last_page ?? 1, shipmentsMeta.value?.last_page ?? 1),
)

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  const filters = { search: search.value, sort: sort.value }
  isLoading.value = true
  error.value = ''
  try {
    const [requests, shipments] = await Promise.all([
      readPage((n) => fetchAvailabilityRequests(n, filters), page.value, requestsMeta.value),
      readPage((n) => fetchShipments(n, filters), page.value, shipmentsMeta.value),
    ])
    if (current !== generation) {
      return
    }
    const now = new Date()
    requestsMeta.value = requests?.meta ?? requestsMeta.value
    shipmentsMeta.value = shipments?.meta ?? shipmentsMeta.value
    rows.value = mergeOrders(
      requests?.requests.map((entry) => fromRequest(entry, now)) ?? [],
      shipments?.shipments.map(fromShipment) ?? [],
      filters.sort,
    )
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

/** A supplier with no offer and no order yet starts from the welcome screen. */
async function welcomeIfNew(): Promise<void> {
  // A search that finds nothing says nothing about the supplier's orders.
  if (search.value || requestsMeta.value?.total !== 0 || shipmentsMeta.value?.total !== 0) {
    return
  }
  if ((await fetchOffersTotal().catch(() => null)) === 0) {
    await router.replace({ name: 'dashboard-welcome' })
  }
}

onMounted(async () => {
  void loadStats()
  openLinkedShipment()
  await load()
  await welcomeIfNew()
})
watch(page, load)
/**
 * The API's labels come in the UI language: read the page (and an open order) again when it
 * changes, including the stored language applied once the Arabic first render is hydrated.
 */
watch(locale, () => {
  void load()
  if (isDetailsOpen.value) {
    void loadDetails()
  }
})
/** Another search or sort starts again from the first page; the page watcher loads it. */
watch([search, sort], () => {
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

const selected = ref<SupplierOrder | null>(null)
const details = ref<SupplierOrderDetails | null>(null)
const isDetailsOpen = ref(false)
const isDetailsLoading = ref(false)
const detailsError = ref('')
let detailsGeneration = 0

function view(order: SupplierOrder): void {
  selected.value = order
  isDetailsOpen.value = true
  replyError.value = ''
  void loadDetails()
}

/**
 * `?shipment={id}`, from the SMS of a paid shipment or a suspension (`/shipments/{id}`, which the
 * router sends here once the supplier is signed in): that shipment's drawer, whatever page its row
 * is on. The query is then dropped, so a reload does not open it again.
 */
function openLinkedShipment(): void {
  const id = Number(route.query.shipment)
  // Signed out (a first load is guarded once mounted): the sign-in keeps the query to come back.
  if (!Number.isSafeInteger(id) || id <= 0 || readStoredSupplierToken() === null) {
    return
  }
  view({
    key: `shipment-${id}`,
    source: 'shipment',
    id,
    number: '',
    date: null,
    total: null,
    status: null,
    statusLabel: null,
    cancellable: false,
  })
  void router.replace({ query: { ...route.query, shipment: undefined } })
}

/** Reads the order the drawer shows; its row then takes the state the details give. */
async function loadDetails(): Promise<void> {
  const order = selected.value
  if (!order) {
    return
  }
  const current = ++detailsGeneration
  details.value = null
  detailsError.value = ''
  isDetailsLoading.value = true
  try {
    const read =
      order.source === 'shipment'
        ? shipmentDetails(await fetchShipment(order.id))
        : requestDetails(await fetchAvailabilityRequest(order.id), new Date())
    if (current !== detailsGeneration) {
      return
    }
    showDetails(read)
  } catch (caught) {
    if (current === detailsGeneration) {
      detailsError.value = errorMessage(caught)
    }
  } finally {
    if (current === detailsGeneration) {
      isDetailsLoading.value = false
    }
  }
}

/** The drawer's order, and its row's state with it. */
function showDetails(read: SupplierOrderDetails): void {
  details.value = read
  updateRow(read)
}

/** A row takes the state (and whether it can be called off) its order now has. */
function updateRow(read: SupplierOrder): void {
  rows.value = rows.value.map((row) =>
    row.key === read.key
      ? {
          ...row,
          status: read.status,
          statusLabel: read.statusLabel,
          cancellable: read.cancellable,
        }
      : row,
  )
}

/** The request changed under the supplier (answered elsewhere, or its deadline passed). */
const STALE_REPLY_CODES = ['closed', 'deadline_passed', 'incomplete']

const isReplying = ref(false)
const replyError = ref('')
/** The server's word on a sent answer («سُجّل ردك على الطلب. شكرًا لك.»), in the dialog. */
const replyResult = ref('')
const isReplyResultOpen = computed({
  get: () => replyResult.value !== '',
  set: (value: boolean) => {
    if (!value) {
      replyResult.value = ''
    }
  },
})

/**
 * Sends the supplier's answer for every part of the request (final; the trader hears of it at
 * once). A refusal shows under the button, and a request that changed meanwhile is read again.
 */
async function reply(items: AvailabilityReplyItem[]): Promise<void> {
  const order = selected.value
  if (!order || order.source !== 'request' || isReplying.value) {
    return
  }
  isReplying.value = true
  replyError.value = ''
  try {
    const { data, message } = await replyToAvailabilityRequest(order.id, items)
    showDetails(requestDetails(data, new Date()))
    replyResult.value = message || t('dashboard.availability.sent')
  } catch (caught) {
    const [field] = caught instanceof ApiError ? Object.values(caught.fieldErrors).flat() : []
    replyError.value = field ?? errorMessage(caught)
    if (caught instanceof ApiError && caught.code && STALE_REPLY_CODES.includes(caught.code)) {
      try {
        showDetails(requestDetails(await fetchAvailabilityRequest(order.id), new Date()))
      } catch {
        // The refusal shown says what happened.
      }
    }
  } finally {
    isReplying.value = false
  }
}

/** The order «الغاء» was pressed on, while its confirmation is open. */
const toCancel = ref<SupplierOrder | null>(null)
const isCancelOpen = computed({
  get: () => toCancel.value !== null,
  set: (value: boolean) => {
    if (!value) {
      toCancel.value = null
    }
  },
})
const isCancelling = ref(false)
/** Why the API refused to call an order off (`payment_started`, `not_cancellable`). */
const cancelError = ref('')

function askCancel(order: SupplierOrder): void {
  cancelError.value = ''
  toCancel.value = order
}

/**
 * Calls the supplier's part of an order off before payment (025 §15); the trader is told. Its row
 * (and the drawer, when it shows that order) takes the new state; a refusal shows above the list,
 * which is read again since the order changed meanwhile.
 */
async function confirmCancel(): Promise<void> {
  const order = toCancel.value
  if (!order || order.source !== 'request' || isCancelling.value) {
    return
  }
  isCancelling.value = true
  cancelError.value = ''
  try {
    const { data, message } = await cancelAvailabilityRequest(order.id)
    const read = requestDetails(data, new Date())
    if (isDetailsOpen.value && selected.value?.key === read.key) {
      showDetails(read)
    } else {
      updateRow(read)
    }
    replyResult.value = message || t('dashboard.home.cancelDone')
    void loadStats()
  } catch (caught) {
    cancelError.value = errorMessage(caught)
    void load()
  } finally {
    isCancelling.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <DashboardStats :stats="stats" />
    <p
      v-if="cancelError"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      {{ cancelError }}
    </p>
    <SupplierOrdersTable
      v-model:search="query"
      v-model:sort="sort"
      v-model:page="page"
      :orders="rows"
      :last-page="lastPage"
      :loading="isLoading"
      :error="error"
      @view="view"
      @cancel="askCancel"
      @retry="load"
    />
    <SupplierOrderDetailsDrawer
      v-model:open="isDetailsOpen"
      :order="selected"
      :details="details"
      :loading="isDetailsLoading"
      :error="detailsError"
      :replying="isReplying"
      :reply-error="replyError"
      @retry="loadDetails"
      @reply="reply"
    />
    <QuoteOfferResultModal v-model:open="isReplyResultOpen" :title="replyResult" :to="null" />
    <!-- Not in the design: «الغاء» asks first, with the products' «نعم / لا» (780:9890). -->
    <ConfirmDeleteModal
      v-model:open="isCancelOpen"
      :title="t('dashboard.home.cancelTitle')"
      :hint="t('dashboard.home.cancelHint')"
      @confirm="confirmCancel"
    />
  </div>
</template>
