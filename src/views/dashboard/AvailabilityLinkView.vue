<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BorderIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-rounded.svg'
import SentIcon from '@/assets/icons/sent--solid-rounded.svg'
import AvailabilityToggle from '@/components/dashboard/availability/AvailabilityToggle.vue'
import SupplierOrderItemRow from '@/components/dashboard/home/SupplierOrderItemRow.vue'
import { requestItem } from '@/components/dashboard/home/supplierOrders'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import SupplierLinkGate from '@/components/dashboard/links/SupplierLinkGate.vue'
import { useSupplierLink } from '@/components/dashboard/links/useSupplierLink'
import QuoteOfferResultModal from '@/components/dashboard/quotes/QuoteOfferResultModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { formatDeadline } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import type { AvailabilityRequest } from '@/services/api/supplier/availability'
import { fetchLinkedAvailability, replyLinkedAvailability } from '@/services/api/supplier/links'
import { amount } from '@/services/api/types'

/**
 * An availability request opened from its WhatsApp link (`{SUPPLIER_PORTAL_URL}/availability/
 * {token}`, spec 008 §3): the PIN card first (Figma 1195:16117), then the request to answer. The
 * design has no frame for it, so it is the pricing page's (863:13271): logo bar, one white card,
 * the parts as bordered rows, the main button at its foot; each part gets the products table's
 * «متوفر» / «غير متوفر» switch. The parts read as in the order drawer (their type, origin and
 * brand, the line at the supplier's price before VAT), with the order's total under them (025 §6).
 * The answer is for every part at once, final, and the trader hears of it at once. The link's
 * access token opens this request only, not the dashboard.
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { link, needsPin, hasAccess, call } = useSupplierLink('availability')

const request = ref<AvailabilityRequest | null>(null)
const isLoading = ref(false)
const loadError = ref('')
/** Each part's answer, by item id: every part available until switched off. */
const choices = ref<Record<number, boolean>>({})
const isSending = ref(false)
const sendError = ref('')
/** The server's word on the sent answer, in the dialog. */
const result = ref('')
const isResultOpen = computed({
  get: () => result.value !== '',
  set: (value: boolean) => {
    if (!value) {
      result.value = ''
    }
  },
})

/** A part read again (in another language) keeps its answer; a new one starts available. */
watch(request, (current) => {
  choices.value = Object.fromEntries(
    (current?.items ?? []).map((item) => [item.id, choices.value[item.id] ?? true]),
  )
})

async function load(): Promise<void> {
  isLoading.value = true
  loadError.value = ''
  try {
    const read = await call(fetchLinkedAvailability)
    if (read) {
      request.value = read
    }
  } catch (caught) {
    loadError.value = errorMessage(caught)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  if (hasAccess()) {
    void load()
  }
})

/** The PIN card opened the link: its request now. */
function opened(): void {
  needsPin.value = false
  void load()
}

/**
 * The request read again for its labels; the one shown stays if the read fails, or if the answer
 * was sent meanwhile (the reply is newer).
 */
async function relabel(): Promise<void> {
  const shown = request.value
  try {
    const read = await call(fetchLinkedAvailability)
    if (read && request.value === shown) {
      request.value = read
    }
  } catch {
    // Nothing changed for the supplier: the request stays as it was read.
  }
}

/**
 * The API's labels (the parts' names, types and origins, the request's and the parts' states) come
 * in the UI language: read the request again when it changes. The answers not sent yet stay. A
 * read that failed is tried again.
 */
watch(locale, () => {
  if (request.value) {
    void relabel()
  } else if (loadError.value) {
    void load()
  }
})

/** A request changed under the supplier: answered from the dashboard, or its deadline passed. */
const STALE_CODES = ['closed', 'deadline_passed', 'incomplete']

async function send(): Promise<void> {
  const current = request.value
  if (!current?.can_reply || isSending.value) {
    return
  }
  isSending.value = true
  sendError.value = ''
  try {
    const items = current.items.map((item) => ({
      id: item.id,
      available: choices.value[item.id] ?? true,
    }))
    const reply = await call((target, access) => replyLinkedAvailability(target, access, items))
    if (reply) {
      request.value = reply.data
      result.value = reply.message || t('dashboard.availability.sent')
    }
  } catch (caught) {
    const [field] = caught instanceof ApiError ? Object.values(caught.fieldErrors).flat() : []
    sendError.value = field ?? errorMessage(caught)
    if (caught instanceof ApiError && caught.code && STALE_CODES.includes(caught.code)) {
      await load()
    }
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader />

    <main
      v-if="needsPin"
      id="main"
      class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-[157px]"
    >
      <SupplierLinkGate :link="link" @opened="opened" />
    </main>

    <main v-else id="main" class="page-container flex-1 pt-[34px] pb-16 lg:pb-[156px]">
      <h1 class="sr-only">{{ t('pageTitles.supplierAvailability') }}</h1>

      <div
        v-if="loadError"
        class="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl bg-white p-8 text-center shadow-card"
        role="alert"
      >
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ loadError }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('dashboard.quotes.retry') }}</BaseButton>
      </div>

      <div
        v-else-if="!request"
        class="grid min-h-[320px] place-items-center rounded-2xl bg-white p-8 text-center shadow-card"
        role="status"
      >
        <p class="text-body-md text-secondary">{{ t('dashboard.quotes.requestLoading') }}</p>
      </div>

      <form
        v-else
        class="flex flex-col items-stretch gap-6 rounded-2xl bg-white px-4 pt-4 pb-6 shadow-card"
        novalidate
        @submit.prevent="send"
      >
        <div class="flex flex-col gap-4">
          <div class="flex flex-col gap-2 sm:flex-row">
            <p
              class="flex h-12 flex-1 items-center gap-1 rounded-lg bg-surface px-4 py-3 text-body-sm"
            >
              <BorderIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span class="text-secondary">{{ t('dashboard.home.details.reference') }}</span>
              <span dir="ltr" class="text-ink">#{{ request.number }}</span>
            </p>
            <p
              class="flex h-12 flex-1 items-center gap-1 rounded-lg bg-surface px-4 py-3 text-body-sm"
            >
              <ClockIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
              <template v-if="request.can_reply">
                <span class="text-secondary">{{ t('dashboard.availability.replyBy') }}</span>
                <span dir="ltr" class="text-ink tabular-nums">{{
                  formatDeadline(request.response_deadline_at)
                }}</span>
              </template>
              <span v-else class="text-ink">{{ request.status_label }}</span>
            </p>
          </div>

          <ul class="flex flex-col gap-4" :aria-label="t('dashboard.quotes.offer.items')">
            <SupplierOrderItemRow
              v-for="item in request.items"
              :key="item.id"
              :item="requestItem(item)"
            >
              <AvailabilityToggle
                v-if="request.can_reply"
                :model-value="choices[item.id] ?? true"
                :part="item.part.number"
                :disabled="isSending"
                @update:model-value="(value) => (choices[item.id] = value)"
              />
              <span
                v-else
                class="rounded-full bg-surface px-2 py-1 whitespace-nowrap text-secondary"
                >{{ item.status_label }}</span
              >
            </SupplierOrderItemRow>
          </ul>
          <!-- As in the order drawer: the total at the end of the row (left in RTL). -->
          <p class="flex items-center justify-end gap-1 text-body-sm text-secondary">
            <PaymentIcon class="size-4 text-primary" aria-hidden="true" />
            {{ t('dashboard.home.details.total') }}
            <PriceTag
              :amount="amount(request.total)"
              :grouping="false"
              class="text-h4 text-primary"
            />
          </p>
        </div>

        <div v-if="request.can_reply" class="flex flex-col gap-2">
          <BaseButton
            type="submit"
            :loading="isSending"
            class="h-[52px]! w-full self-start py-4 sm:w-[375px]"
          >
            <template #icon><SentIcon class="size-5" aria-hidden="true" /></template>
            {{ t('dashboard.availability.confirm') }}
          </BaseButton>
          <p v-if="sendError" class="text-caption text-error" role="alert">{{ sendError }}</p>
        </div>
      </form>
    </main>

    <DashboardFooter />

    <QuoteOfferResultModal v-model:open="isResultOpen" :title="result" :to="null" />
  </div>
</template>
