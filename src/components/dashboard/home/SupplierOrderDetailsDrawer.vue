<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-rounded.svg'
import SentIcon from '@/assets/icons/sent--solid-rounded.svg'
import PartTags from '@/components/catalog/PartTags.vue'
import AvailabilityToggle from '@/components/dashboard/availability/AvailabilityToggle.vue'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { formatDate, formatDeadline } from '@/composables/useDateTime'
import type { AvailabilityReplyItem } from '@/services/api/supplier/availability'

import SupplierOrderStatus from './SupplierOrderStatus.vue'
import type { SupplierOrder, SupplierOrderDetails } from './supplierOrders'

/**
 * "Order details" side panel (Figma 780:945 paid, 879:14555 customer hidden until payment). The
 * header shows the row at once; the items and the trader's shipping details (`details`, sent for
 * a paid order only, C-179) once read.
 *
 * An availability request still waiting for the supplier's answer (`canReply`) gets a «متوفر» /
 * «غير متوفر» switch on each part, every part available to start with, its reply deadline, and
 * «تأكيد التوفر» at the foot: the answer for every part at once, final (spec 008 §2). The design
 * draws no reply here; the switch and button are the dashboard's own (products table, buttons).
 */
const props = defineProps<{
  order: SupplierOrder | null
  details: SupplierOrderDetails | null
  loading?: boolean
  error?: string
  /** The answer is being sent. */
  replying?: boolean
  /** Why the answer was refused, under the button. */
  replyError?: string
}>()
const emit = defineEmits<{ retry: []; reply: [items: AvailabilityReplyItem[]] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const shown = computed(() => props.details ?? props.order)
const canReply = computed(() => Boolean(props.details?.canReply))

/** Each part's answer, by item id; every part available until switched off. */
const choices = ref<Record<number, boolean>>({})
watch(
  () => props.details,
  (details) => {
    choices.value = Object.fromEntries((details?.items ?? []).map((item) => [item.id, true]))
  },
  { immediate: true },
)

function reply(): void {
  if (!props.details || props.replying) {
    return
  }
  emit(
    'reply',
    props.details.items.map((item) => ({ id: item.id, available: choices.value[item.id] ?? true })),
  )
}
</script>

<template>
  <DashboardDrawer v-model:open="open" :title="t('dashboard.home.details.title')">
    <!-- A shipment opened from its SMS link has no row: its number waits for the details. -->
    <template v-if="shown?.number" #subheader>
      <div class="flex flex-col items-start gap-2">
        <div class="flex flex-wrap items-center gap-6 text-body-sm">
          <span class="flex items-center gap-1">
            <BorderIcon class="size-4 text-primary" aria-hidden="true" />
            <span class="text-secondary">{{ t('dashboard.home.details.reference') }}</span>
            <span dir="ltr" class="text-ink">#{{ shown.number }}</span>
          </span>
          <span class="flex items-center gap-1">
            <CalendarIcon class="size-4 text-primary" aria-hidden="true" />
            <span class="text-secondary">{{ t('dashboard.home.details.date') }}</span>
            <span class="text-ink tabular-nums">{{
              shown.date ? formatDate(shown.date) : '—'
            }}</span>
          </span>
        </div>
        <SupplierOrderStatus :status="shown.status" :label="shown.statusLabel" />
        <p v-if="details?.canReply && details.replyBy" class="flex items-center gap-1 text-body-sm">
          <ClockIcon class="size-4 text-primary" aria-hidden="true" />
          <span class="text-secondary">{{ t('dashboard.availability.replyBy') }}</span>
          <span dir="ltr" class="text-ink tabular-nums">{{ formatDeadline(details.replyBy) }}</span>
        </p>
      </div>
    </template>

    <template v-if="shown">
      <div
        v-if="error"
        class="flex flex-col items-center gap-4 px-6 py-10 text-center text-body-md"
        role="alert"
      >
        <p class="flex items-center gap-2 text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ error }}
        </p>
        <BaseButton variant="outline" @click="emit('retry')">
          {{ t('shop.payment.retry') }}
        </BaseButton>
      </div>
      <p
        v-else-if="loading || !details"
        class="px-6 py-10 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('dashboard.home.details.loading') }}
      </p>
      <template v-else>
        <section
          class="flex flex-col gap-4 border-b border-line px-6 py-4"
          aria-labelledby="order-items-title"
        >
          <h3 id="order-items-title" class="rounded-lg bg-surface p-3 text-h4 text-ink">
            {{ t('dashboard.home.details.items') }}
          </h3>
          <ul class="flex flex-col gap-4">
            <li
              v-for="item in details.items"
              :key="item.id"
              class="flex items-start justify-between gap-8 rounded-xl border border-line p-3"
            >
              <div class="flex min-w-0 flex-col items-start gap-2">
                <p class="text-body-md text-ink">{{ item.name }}</p>
                <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
                <PartTags v-if="item.type" :type="item.type" :country-id="item.countryId" />
              </div>
              <div class="flex shrink-0 items-center gap-6 text-body-sm">
                <!-- Not in the design: an item not to ship (cancelled, on hold) or refunded. -->
                <span
                  v-if="item.statusLabel && !canReply"
                  class="rounded-full bg-surface px-2 py-1 whitespace-nowrap text-secondary"
                  >{{ item.statusLabel }}</span
                >
                <AvailabilityToggle
                  v-if="canReply"
                  :model-value="choices[item.id] ?? true"
                  :part="item.partNumber"
                  :disabled="replying"
                  @update:model-value="(value) => (choices[item.id] = value)"
                />
                <span class="text-secondary">{{
                  t('dashboard.home.details.pieces', { count: item.quantity })
                }}</span>
                <PriceTag
                  v-if="item.price !== null"
                  :amount="item.price"
                  decimals
                  :grouping="false"
                  small-symbol
                  class="text-body-sm text-ink"
                />
                <span v-else class="text-placeholder" aria-hidden="true">—</span>
              </div>
            </li>
          </ul>
          <!-- The total sits at the end of the row (left in RTL), as in Figma "Order details". -->
          <p class="flex items-center justify-end gap-1 text-body-sm text-secondary">
            <PaymentIcon class="size-4 text-primary" aria-hidden="true" />
            {{ t('dashboard.home.details.total') }}
            <PriceTag
              v-if="details.total !== null"
              :amount="details.total"
              :grouping="false"
              class="text-h4 text-primary"
            />
            <span v-else class="text-h4 text-placeholder" aria-hidden="true">—</span>
          </p>
        </section>

        <section class="flex flex-col gap-4 px-6 py-4" aria-labelledby="order-customer-title">
          <h3 id="order-customer-title" class="rounded-lg bg-surface p-3 text-h4 text-ink">
            {{ t('dashboard.home.details.customer') }}
          </h3>
          <dl v-if="details.customer" class="flex flex-col gap-3 px-3">
            <div class="flex flex-col items-start gap-1 border-b border-line pb-3">
              <dt class="text-body-sm text-secondary">{{ t('dashboard.home.details.name') }}</dt>
              <dd class="text-body-md text-ink">{{ details.customer.name }}</dd>
            </div>
            <div class="flex flex-col items-start gap-1 border-b border-line pb-3">
              <dt class="text-body-sm text-secondary">{{ t('dashboard.home.details.phone') }}</dt>
              <dd dir="ltr" class="text-body-md text-ink">{{ details.customer.phone }}</dd>
            </div>
            <div class="flex flex-col items-start gap-1">
              <dt class="text-body-sm text-secondary">
                {{ t('dashboard.home.details.address') }}
              </dt>
              <dd class="text-body-lg text-ink">{{ details.customer.address }}</dd>
            </div>
          </dl>
          <p v-else class="px-3 text-body-sm text-secondary">
            {{ t('dashboard.home.details.hiddenCustomer') }}
          </p>
        </section>
      </template>
    </template>

    <template v-if="canReply && !loading && !error" #footer>
      <div class="flex flex-col gap-2">
        <BaseButton block :loading="replying" @click="reply">
          <template #icon><SentIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.availability.confirm') }}
        </BaseButton>
        <p v-if="replyError" class="text-caption text-error" role="alert">{{ replyError }}</p>
      </div>
    </template>
  </DashboardDrawer>
</template>
