<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import LocationIcon from '@/assets/icons/location-04--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import OrderActionButton from '@/components/orders/OrderActionButton.vue'
import OrderMeta from '@/components/orders/OrderMeta.vue'
import OrderSummaryBar from '@/components/orders/OrderSummaryBar.vue'
import OrderTracker from '@/components/orders/OrderTracker.vue'
import SellerOrderBlock from '@/components/orders/SellerOrderBlock.vue'
import ShipmentCard from '@/components/orders/ShipmentCard.vue'
import type { Order as UiOrder } from '@/components/orders/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { useOrderInvoice } from '@/composables/useOrderInvoice'
import { ApiError } from '@/services/api/client'
import {
  awaitsPayment,
  fetchOrder,
  fetchShipments,
  sellerStatus,
  stageChip,
  toSellerOrders,
  toShipments,
  withIssue,
  type Order,
  type OrderShipments,
} from '@/services/api/orders'
import { fetchPaymentIssue, summarize, type PaymentIssue } from '@/services/api/payments'
import { useAuthStore } from '@/stores/auth'

/**
 * One order (`/orders/{reference}`): its totals, the delivery address, the supplier parts still
 * waiting (availability or payment), and the paid ones as shipments with their stage and the way
 * to a return or a «لم تصل» report (spec 011).
 */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate, formatDeadline } = useDateTime()
const invoice = useOrderInvoice()
const auth = useAuthStore()

const state = ref<'loading' | 'ready' | 'missing' | 'error'>('loading')
const order = ref<Order | null>(null)
const shipments = ref<OrderShipments | null>(null)
/** The latest payment's rejected receipt or short transfer (C-262). */
const issue = ref<PaymentIssue | null>(null)
const loadError = ref('')

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    const [nextOrder, nextShipments] = await Promise.all([
      fetchOrder(props.id),
      fetchShipments(props.id),
    ])
    issue.value = awaitsPayment(nextOrder) ? await fetchPaymentIssue(props.id) : null
    order.value = nextOrder
    shipments.value = nextShipments
    state.value = 'ready'
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      state.value = 'missing'
      return
    }
    loadError.value = errorMessage(error)
    state.value = 'error'
  }
}

onMounted(() => {
  void load()
  if (!auth.account) {
    void auth.loadAccount().catch(() => null)
  }
})
watch(() => props.id, load)
/** Statuses and supplier labels come back in the request's language only. */
watch(locale, load)

/** The items still in the order: not refused by their supplier, not lapsed. */
const kept = computed(
  () =>
    order.value?.items.filter(
      (item) => item.status !== 'unavailable' && item.status !== 'lapsed',
    ) ?? [],
)
const isPaid = computed(() => order.value?.items.some((item) => item.status === 'paid') ?? false)
const summary = computed(() =>
  summarize(
    kept.value,
    kept.value.reduce((sum, item) => sum + Number(item.line_total), 0).toFixed(2),
  ),
)
/**
 * What the trader must do next (availability, payment), else where the paid items are: the
 * order's stage from its shipments (spec 023 §3), «تم الدفع» on servers without it.
 */
const status = computed<Pick<UiOrder, 'status' | 'statusLabel'>>(() => {
  const items = order.value?.items ?? []
  const next = sellerStatus(items)
  const stage = shipments.value?.stage
  return next === 'paid' && stage
    ? stageChip(stage)
    : { status: withIssue(next, items, issue.value).status }
})
const header = computed<UiOrder | null>(() =>
  order.value
    ? {
        id: order.value.reference,
        number: order.value.reference,
        kind: isPaid.value ? 'placed' : 'request',
        ...status.value,
        date: formatDate(order.value.requested_at),
        total: summary.value.total,
        items: [],
        shipments: [],
      }
    : null,
)
/** Supplier parts with nothing paid yet: availability, payment, or dropped. */
const waiting = computed(() =>
  order.value
    ? toSellerOrders(order.value, formatDeadline, issue.value).filter(
        (entry) =>
          !order.value?.items.some((item) => item.label === entry.seller && item.status === 'paid'),
      )
    : [],
)
const shipmentCards = computed(() =>
  order.value && shipments.value ? toShipments(order.value, shipments.value) : [],
)
/** paid → shipping → delivered: delivered once every paid item counts as received. */
const completedSteps = computed(() => {
  const stages = shipments.value?.items.map((item) => item.stage.value) ?? []
  return stages.length && stages.every((stage) => stage !== 'in_transit' && stage !== 'on_hold')
    ? 3
    : 2
})
const address = computed(() => {
  const current = auth.account?.default_address
  return current ? `${current.delivery_city.name}، ${current.address}` : ''
})
</script>

<template>
  <PageHero
    :title="t('orders.titles.details')"
    :breadcrumbs="[
      { label: t('orders.home'), to: { name: 'home' } },
      { label: t('orders.orders'), to: { name: 'orders' } },
      { label: t('orders.titles.details') },
    ]"
  />

  <div class="page-container mt-12">
    <p
      v-if="state === 'loading'"
      class="rounded-2xl bg-white p-10 text-center text-body-md text-secondary"
      role="status"
    >
      {{ t('orders.loading') }}
    </p>
    <div
      v-else-if="state !== 'ready' || !header || !order"
      class="flex flex-col items-center gap-4 rounded-2xl bg-white p-10 text-center"
    >
      <p class="text-h3 text-ink" :role="state === 'error' ? 'alert' : undefined">
        {{ state === 'error' ? loadError : t('orders.details.notFound') }}
      </p>
      <BaseButton v-if="state === 'error'" variant="outline" @click="load">
        {{ t('shop.payment.retry') }}
      </BaseButton>
      <BaseButton v-else :to="{ name: 'orders' }">{{ t('orders.orders') }}</BaseButton>
    </div>

    <article v-else class="flex flex-col gap-8 rounded-2xl border border-line bg-white p-4">
      <OrderSummaryBar :order="header">
        <template #actions>
          <OrderActionButton
            v-if="isPaid"
            :aria-busy="invoice.loadingFor.value === order.reference || undefined"
            @click="invoice.open(order.reference)"
          >
            {{ t('orders.actions.invoice') }}
          </OrderActionButton>
        </template>
      </OrderSummaryBar>
      <p
        v-if="invoice.error.value"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ invoice.error.value }}
      </p>

      <OrderTracker v-if="isPaid" :completed="completedSteps" />

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          class="flex flex-col gap-4 rounded-2xl border border-line bg-white"
          aria-labelledby="summary-title"
        >
          <h2 id="summary-title" class="border-b border-line p-4 text-h4 text-ink">
            {{ t('orders.details.summary') }}
          </h2>
          <div class="flex flex-col gap-4 px-4 pb-4">
            <dl class="flex flex-col gap-4 text-body-md text-secondary">
              <div class="flex h-7 items-center justify-between">
                <dt>{{ t('orders.details.piecesCount') }}</dt>
                <dd>
                  <i18n-t keypath="orders.pieces" tag="span" scope="global">
                    <template #count>
                      <span class="text-h4 text-ink">{{ summary.count }}</span>
                    </template>
                  </i18n-t>
                </dd>
              </div>
              <div class="flex h-7 items-center justify-between">
                <dt>{{ t('orders.details.subtotal') }}</dt>
                <dd>
                  <PriceTag
                    :grouping="false"
                    :amount="summary.subtotal"
                    class="text-h4 text-primary"
                  />
                </dd>
              </div>
              <div class="flex h-7 items-center justify-between">
                <dt>{{ t('orders.details.vat') }}</dt>
                <dd>
                  <PriceTag :grouping="false" :amount="summary.vat" class="text-h4 text-primary" />
                </dd>
              </div>
            </dl>
            <div
              class="flex items-center justify-between rounded-lg bg-surface p-2 text-body-md text-secondary"
            >
              <span>{{ t('orders.details.grandTotal') }}</span>
              <PriceTag :grouping="false" :amount="summary.total" class="text-h3 text-primary" />
            </div>
          </div>
        </section>

        <div class="flex flex-col gap-4">
          <section
            class="flex flex-col gap-4 rounded-2xl border border-line bg-white pb-6"
            aria-labelledby="shipping-title"
          >
            <h2 id="shipping-title" class="border-b border-line p-4 text-h4 text-ink">
              {{ t('orders.details.shipping') }}
            </h2>
            <div class="flex flex-col items-start gap-2 px-6">
              <p class="text-body-md text-ink">{{ auth.account?.name }}</p>
              <!-- The address may be long: let it wrap inside the card on phones. -->
              <OrderMeta
                :icon="LocationIcon"
                :label="t('orders.details.address')"
                class="max-w-full flex-wrap whitespace-normal!"
                >{{ address }}</OrderMeta
              >
            </div>
          </section>
        </div>
      </div>

      <SellerOrderBlock
        v-for="entry in waiting"
        :key="entry.id"
        :entry="entry"
        :order-id="order.reference"
      />

      <div v-if="shipmentCards.length" class="flex flex-col gap-2">
        <ShipmentCard
          v-for="shipment in shipmentCards"
          :key="shipment.id"
          :shipment="shipment"
          :order-id="order.reference"
          allow-return
        />
      </div>
      <p v-if="isPaid && shipments?.return_policy" class="text-body-sm text-secondary">
        {{ shipments.return_policy }}
      </p>
    </article>
  </div>
</template>
