<script setup lang="ts">
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import SupplierLinkGate from '@/components/dashboard/links/SupplierLinkGate.vue'
import { useSupplierLink } from '@/components/dashboard/links/useSupplierLink'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import RiyalIcon from '@/assets/brand/riyal.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import CancelIcon from '@/assets/icons/cancel-01--stroke-rounded.svg'
import SentIcon from '@/assets/icons/sent--solid-rounded.svg'
import ConfirmDeleteModal from '@/components/dashboard/products/ConfirmDeleteModal.vue'
import QuoteOfferResultModal from '@/components/dashboard/quotes/QuoteOfferResultModal.vue'
import type { SupplierQuoteItem } from '@/components/dashboard/quotes/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { formatDate } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import {
  declineLinkedRfq,
  fetchLinkedRfq,
  sendLinkedRfqOffer,
  withdrawLinkedRfqOffer,
} from '@/services/api/supplier/links'
import {
  declineSupplierRfq,
  fetchSupplierRfq,
  halalasToRiyals,
  riyalsToHalalas,
  sendSupplierOffer,
  toSupplierQuote,
  withdrawSupplierOffer,
  type SupplierOfferLine,
  type SupplierRfq,
} from '@/services/api/supplier/rfqs'

/**
 * Pricing page a supplier opens for a quotation request (Figma 863:13271): standalone, with only
 * the logo in the header so it also works from a notification link.
 *
 * Each requested part takes the price of one piece before VAT (the owner's decision of 2026-12-09,
 * which replaces the design's one price for the quantity; the new frame is to come), as the API
 * wants it (spec 014 §2, C-138): every part, no partial offer. The total under the parts is
 * computed here: each price times its quantity. «الكمية غير متوفره لدي حاليا» declines the request
 * while it can be priced (025 §16): the invitation ends, a standing offer is withdrawn with it, and
 * the trader is told. Once it cannot be priced (`can_quote` false: declined, closed, or past the
 * reply deadline) the prices are read-only, with no submit, and a note says why; a standing offer
 * can then only be withdrawn («سحب العرض», after a confirmation: it cannot be sent again).
 *
 * `linkToken`: opened from the request's WhatsApp link (`/rfq/{token}`, spec 014 §3) instead of the
 * dashboard. The PIN card (Figma 1195:16117) comes first; its access token then reads and answers
 * this request only (`rfq-links/{token}`), with the same shapes and refusals. No dashboard session
 * goes with it, so the page has no «رجوع» and its dialog only closes.
 */
const props = defineProps<{ linkToken?: string }>()
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const route = useRoute()
const isLink = computed(() => Boolean(props.linkToken))
const { needsPin, hasAccess, call, link } = useSupplierLink('rfq')

/** The request's calls: the dashboard's (`supplier/rfqs/{reference}`) or the link's. `null` when
 * the link asks for its PIN again. */
const source = {
  read: (): Promise<SupplierRfq | null> =>
    isLink.value ? call(fetchLinkedRfq) : fetchSupplierRfq(reference.value),
  offer: (lines: SupplierOfferLine[]): Promise<SupplierRfq | null> =>
    isLink.value
      ? call((target, access) => sendLinkedRfqOffer(target, access, lines))
      : sendSupplierOffer(reference.value, lines),
  withdraw: (): Promise<SupplierRfq | null> =>
    isLink.value ? call(withdrawLinkedRfqOffer) : withdrawSupplierOffer(reference.value),
  decline: (): Promise<SupplierRfq | null> =>
    isLink.value ? call(declineLinkedRfq) : declineSupplierRfq(reference.value),
}

/** After these the request changed under the supplier: read it again for its state. */
const STALE_CODES = [
  'rfq_closed',
  'rfq_quoting_closed',
  'supplier_suspended',
  'offer_not_withdrawable',
  'not_declinable',
]

const reference = computed(() => String(route.params.id))
const rfq = ref<SupplierRfq | null>(null)
const isLoading = ref(true)
const notFound = ref(false)
const loadError = ref('')

const items = computed<SupplierQuoteItem[]>(() =>
  rfq.value ? (toSupplierQuote(rfq.value).items ?? []) : [],
)
/** Each part's price of one piece, as typed, by item id. */
const prices = ref<Record<number, string>>({})
/** The API's refusal of one part's price (`lines.N.*`), by item id. */
const lineRefusals = ref<Record<number, string>>({})
const showErrors = ref(false)
const isSubmitting = ref(false)
const isWithdrawing = ref(false)
const isDeclining = ref(false)
const isWithdrawConfirmOpen = ref(false)
/** What the API (or a guard before it) said about the offer, under the total. */
const submitError = ref('')
const declineError = ref('')
const result = ref<'sent' | 'declined' | 'withdrawn' | null>(null)
const isResultOpen = computed({
  get: () => result.value !== null,
  set: (value: boolean) => {
    if (!value) {
      result.value = null
    }
  },
})
const resultTitle = computed(() => {
  switch (result.value) {
    case 'declined':
      return t('dashboard.quotes.offer.declinedTitle')
    case 'withdrawn':
      return t('dashboard.quotes.offer.withdrawnTitle')
    default:
      return t('dashboard.quotes.offer.sentTitle')
  }
})

/**
 * «أصلي · اليابان» after the part number: the catalog's type (its name as the API sends it, ours
 * otherwise) and origin; nothing for a part that is not in the catalog.
 */
function partDetails(item: SupplierQuoteItem): string {
  const type = item.typeLabel || (item.type ? t(`catalog.partTypes.${item.type}`) : '')
  return [type, item.origin ?? ''].filter(Boolean).join(' · ')
}

async function load(): Promise<void> {
  isLoading.value = true
  loadError.value = ''
  notFound.value = false
  try {
    const read = await source.read()
    if (read) {
      rfq.value = read
      prefill()
    }
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 404) {
      notFound.value = true
    } else {
      loadError.value = errorMessage(caught)
    }
  } finally {
    isLoading.value = false
  }
}

/**
 * Whether the offer's prices still mean something here: it stands, or (withdrawn) they start a new
 * one. Not once it went with a decline (025 §16) or was withdrawn for good: the trader has no offer.
 */
function offerShown(read: SupplierRfq): boolean {
  return read.status !== 'declined' && (read.can_quote || !read.withdrawn)
}

/** The prices of the offer already sent (or withdrawn), as a starting point; typed ones stay. */
function prefill(): void {
  if (!rfq.value || !offerShown(rfq.value)) {
    return
  }
  for (const line of rfq.value.offer?.lines ?? []) {
    if (!prices.value[line.rfq_item_id]) {
      prices.value[line.rfq_item_id] = halalasToRiyals(line.unit_price_halalas)
    }
  }
}

onMounted(() => {
  if (!isLink.value || hasAccess()) {
    void load()
  }
})

/** The PIN card opened the link: its request now. */
function opened(): void {
  needsPin.value = false
  void load()
}

/**
 * The request read again after a refusal (its state changed) or in another language: the price
 * typed stays. An answer that came meanwhile (the offer sent, declined or withdrawn) is newer: it
 * stays too.
 */
async function refresh(): Promise<void> {
  const shown = rfq.value
  try {
    const read = await source.read()
    if (read && rfq.value === shown) {
      rfq.value = read
    }
  } catch {
    // The refusal already shown says what happened; a new language keeps the request as read.
  }
}

/**
 * The API's labels (the parts' names, types and origins) come in the UI language: read the request
 * again when it changes, as after a refusal, so the prices typed stay. A read that failed is tried
 * again. The first read, still on its way while the page hydrates, already asked in the stored one.
 */
watch(locale, () => {
  if (rfq.value) {
    void refresh()
  } else if (loadError.value) {
    void load()
  }
})

/** A part's price of one piece in halalas, or `null` while it is not a valid amount. */
function unitHalalas(item: SupplierQuoteItem): number | null {
  return riyalsToHalalas(prices.value[item.id] ?? '')
}

/** The offer's lines once every part has its price; `null` before. */
const offerLines = computed<SupplierOfferLine[] | null>(() => {
  const lines: SupplierOfferLine[] = []
  for (const item of items.value) {
    const halalas = unitHalalas(item)
    if (halalas === null) {
      return null
    }
    lines.push({ rfq_item_id: item.id, unit_price_halalas: halalas })
  }
  return lines.length > 0 ? lines : null
})

/** Before VAT: each part's price times its quantity, the parts not priced yet left out. */
const totalHalalas = computed(() =>
  items.value.reduce((sum, item) => sum + (unitHalalas(item) ?? 0) * item.quantity, 0),
)

/** A request that can no longer be priced and has no prices to show has nothing to total. */
const showTotal = computed(() => rfq.value?.can_quote === true || totalHalalas.value > 0)

/** The request as the decline or the withdrawal left it; the offer's prices go with the offer. */
function settle(read: SupplierRfq): void {
  rfq.value = read
  if (!offerShown(read)) {
    prices.value = {}
  }
}

function lineError(item: SupplierQuoteItem): string {
  if (lineRefusals.value[item.id]) {
    return lineRefusals.value[item.id]!
  }
  return showErrors.value && unitHalalas(item) === null
    ? t('dashboard.quotes.offer.unitPriceRequired')
    : ''
}

function onPriceInput(item: SupplierQuoteItem, event: Event): void {
  const target = event.target as HTMLInputElement
  const typed = target.value.replace(/[^\d.]/g, '')
  prices.value[item.id] = typed
  target.value = typed
  delete lineRefusals.value[item.id]
  submitError.value = ''
}

/**
 * Puts the API's refusal where it belongs: a part's price (`lines.N.unit_price_halalas`) under
 * that part, anything else under the total.
 */
function showRefusal(caught: unknown): void {
  const refusals: Record<number, string> = {}
  let other = ''
  if (caught instanceof ApiError) {
    for (const [field, messages] of Object.entries(caught.fieldErrors)) {
      const index = /^lines\.(\d+)\./.exec(field)?.[1]
      const item = index === undefined ? undefined : items.value[Number(index)]
      if (item && messages[0]) {
        refusals[item.id] = messages[0]
      } else if (!other && messages[0]) {
        other = messages[0]
      }
    }
  }
  lineRefusals.value = refusals
  submitError.value = other || (Object.keys(refusals).length > 0 ? '' : errorMessage(caught))
}

/**
 * Sends (or replaces) the offer, once every part has its price; the trader sees it at once. A
 * refusal is shown under its part or the total, and when the request changed meanwhile it is read
 * again. Never sent again on its own.
 */
async function submit(): Promise<void> {
  if (!rfq.value || isSubmitting.value) {
    return
  }
  showErrors.value = true
  submitError.value = ''
  lineRefusals.value = {}
  if (!rfq.value.can_quote) {
    submitError.value = t('dashboard.quotes.offer.cannotQuote')
    return
  }
  const lines = offerLines.value
  if (!lines) {
    return
  }
  isSubmitting.value = true
  try {
    const sent = await source.offer(lines)
    if (sent) {
      rfq.value = sent
      result.value = 'sent'
    }
  } catch (caught) {
    showRefusal(caught)
    if (caught instanceof ApiError && caught.code && STALE_CODES.includes(caught.code)) {
      await refresh()
    }
  } finally {
    isSubmitting.value = false
  }
}

/** Why the prices cannot be changed: declined, past the deadline (with or without an offer). */
const readOnlyNote = computed(() => {
  if (rfq.value?.status === 'declined') {
    return t('dashboard.quotes.offer.declinedNote')
  }
  return rfq.value?.can_withdraw
    ? t('dashboard.quotes.offer.readOnly')
    : t('dashboard.quotes.offer.closedNote')
})

/** A refusal under the button; a request that changed meanwhile is read again. */
async function refuse(caught: unknown): Promise<void> {
  declineError.value = errorMessage(caught)
  if (caught instanceof ApiError && caught.code && STALE_CODES.includes(caught.code)) {
    await refresh()
  }
}

/** «الكمية غير متوفره لدي حاليا»: final, the trader is told and a standing offer goes with it. */
async function decline(): Promise<void> {
  if (!rfq.value?.can_quote || isDeclining.value) {
    return
  }
  isDeclining.value = true
  declineError.value = ''
  try {
    const declined = await source.decline()
    if (declined) {
      settle(declined)
      result.value = 'declined'
    }
  } catch (caught) {
    await refuse(caught)
  } finally {
    isDeclining.value = false
  }
}

/** «سحب العرض» past the reply deadline, once confirmed. */
async function withdraw(): Promise<void> {
  if (!rfq.value?.can_withdraw || isWithdrawing.value) {
    return
  }
  isWithdrawing.value = true
  declineError.value = ''
  try {
    const withdrawn = await source.withdraw()
    if (withdrawn) {
      settle(withdrawn)
      result.value = 'withdrawn'
    }
  } catch (caught) {
    await refuse(caught)
  } finally {
    isWithdrawing.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader :back="isLink ? undefined : { name: 'dashboard-quotes' }" />

    <main
      v-if="isLink && needsPin"
      id="main"
      class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-[157px]"
    >
      <SupplierLinkGate :link="link" @opened="opened" />
    </main>

    <main v-else id="main" class="page-container flex-1 pt-[34px] pb-16 lg:pb-[156px]">
      <div
        v-if="isLoading"
        class="grid min-h-[320px] place-items-center rounded-2xl bg-white p-8 text-center shadow-card"
        role="status"
      >
        <p class="text-body-md text-secondary">{{ t('dashboard.quotes.requestLoading') }}</p>
      </div>

      <div
        v-else-if="notFound"
        class="grid min-h-[320px] place-items-center rounded-2xl bg-white p-8 text-center shadow-card"
      >
        <p class="text-body-md text-secondary">{{ t('dashboard.quotes.offer.notFound') }}</p>
      </div>

      <div
        v-else-if="loadError || !rfq"
        class="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl bg-white p-8 text-center shadow-card"
        role="alert"
      >
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ loadError }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('dashboard.quotes.retry') }}</BaseButton>
      </div>

      <form
        v-else
        class="flex flex-col items-stretch gap-6 rounded-2xl bg-white px-4 pt-4 pb-6 shadow-card"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col gap-4">
          <p class="flex h-12 items-center gap-1 rounded-lg bg-surface px-4 py-3 text-body-sm">
            <CalendarIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span class="text-secondary">{{ t('dashboard.quotes.offer.requestDate') }}</span>
            <span class="text-ink tabular-nums">{{ formatDate(rfq.created_at) }}</span>
          </p>

          <ul class="flex flex-col gap-4" :aria-label="t('dashboard.quotes.offer.items')">
            <li
              v-for="item in items"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-line p-3"
            >
              <div class="flex min-w-0 flex-col items-start gap-2">
                <span class="text-body-md text-pretty text-ink">{{ item.name }}</span>
                <span class="text-body-md text-muted">
                  <bdi dir="ltr">{{ item.partNumber }}</bdi>
                  <template v-if="partDetails(item)"> · {{ partDetails(item) }}</template>
                </span>
              </div>
              <div class="flex shrink-0 items-center gap-4">
                <span class="text-body-md text-ink">
                  {{ t('dashboard.quotes.offer.quantity', { count: item.quantity }) }}
                </span>
                <label
                  class="flex h-12 w-[160px] items-center gap-2 rounded-xl border bg-white px-4 py-3 transition-colors focus-within:border-accent"
                  :class="lineError(item) ? 'border-error' : 'border-line'"
                >
                  <span class="sr-only">{{
                    t('dashboard.quotes.offer.unitPriceFor', { part: item.partNumber })
                  }}</span>
                  <input
                    :value="prices[item.id] ?? ''"
                    :readonly="!rfq.can_quote"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0"
                    class="min-w-0 flex-1 bg-transparent text-body-md text-ink outline-none placeholder:text-ink read-only:text-secondary"
                    :aria-invalid="lineError(item) ? true : undefined"
                    :aria-describedby="lineError(item) ? `quote-price-error-${item.id}` : undefined"
                    @input="onPriceInput(item, $event)"
                  />
                  <RiyalIcon class="h-5 w-[18px] shrink-0 text-secondary" aria-hidden="true" />
                </label>
              </div>
              <p
                v-if="lineError(item)"
                :id="`quote-price-error-${item.id}`"
                class="w-full text-end text-caption text-error"
                role="alert"
              >
                {{ lineError(item) }}
              </p>
            </li>
          </ul>
        </div>

        <p
          v-if="!rfq.can_quote"
          class="flex items-center gap-2 rounded-lg bg-surface p-3 text-body-sm text-ink"
          role="status"
        >
          <AlertIcon class="size-5 shrink-0 text-secondary" aria-hidden="true" />
          {{ readOnlyNote }}
        </p>

        <div v-if="rfq.can_quote || rfq.can_withdraw || declineError" class="flex flex-col gap-2">
          <button
            v-if="rfq.can_quote"
            type="button"
            class="inline-flex h-[46px] w-full items-center justify-center gap-2 self-start rounded-xl border border-error px-6 py-2 text-button text-error transition-colors hover:bg-error/5 disabled:opacity-60 sm:w-[264px]"
            :disabled="isDeclining"
            :aria-busy="isDeclining || undefined"
            @click="decline"
          >
            <CancelIcon class="size-5" aria-hidden="true" />
            {{ t('dashboard.quotes.offer.unavailable') }}
          </button>
          <button
            v-else-if="rfq.can_withdraw"
            type="button"
            class="inline-flex h-[46px] w-full items-center justify-center gap-2 self-start rounded-xl border border-error px-6 py-2 text-button text-error transition-colors hover:bg-error/5 disabled:opacity-60 sm:w-[264px]"
            :disabled="isWithdrawing"
            :aria-busy="isWithdrawing || undefined"
            @click="isWithdrawConfirmOpen = true"
          >
            <CancelIcon class="size-5" aria-hidden="true" />
            {{ t('dashboard.quotes.details.withdrawOffer') }}
          </button>
          <p v-if="declineError" class="text-caption text-error" role="alert">
            {{ declineError }}
          </p>
        </div>

        <hr v-if="showTotal" class="border-line" />

        <section
          v-if="showTotal"
          class="flex flex-col gap-4 rounded-2xl bg-surface p-6"
          aria-labelledby="quote-total-title"
        >
          <h2 id="quote-total-title" class="text-h4 text-ink">
            {{ t('dashboard.quotes.offer.total') }}
          </h2>
          <div class="flex w-full flex-col gap-2 sm:w-[351px]">
            <output
              class="flex h-12 items-center rounded-xl border border-line bg-white px-4 py-3 text-body-md text-ink"
              aria-labelledby="quote-total-title"
              aria-live="polite"
            >
              <PriceTag :amount="totalHalalas / 100" />
            </output>
            <p class="text-caption text-secondary">{{ t('dashboard.quotes.offer.totalHint') }}</p>
            <p
              v-if="submitError"
              id="quote-offer-error"
              class="text-caption text-error"
              role="alert"
            >
              {{ submitError }}
            </p>
          </div>
        </section>

        <BaseButton
          v-if="rfq.can_quote"
          type="submit"
          :loading="isSubmitting"
          class="h-[52px]! w-full self-start py-4 sm:w-[375px]"
        >
          <template #icon><SentIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.quotes.offer.submit') }}
        </BaseButton>
      </form>
    </main>
    <DashboardFooter />

    <QuoteOfferResultModal
      v-model:open="isResultOpen"
      :title="resultTitle"
      :to="isLink ? null : undefined"
    />
    <!-- As the offer drawer's «سحب العرض» (not in the design): it cannot be sent again. -->
    <ConfirmDeleteModal
      v-model:open="isWithdrawConfirmOpen"
      :title="t('dashboard.quotes.details.withdrawTitle')"
      :hint="t('dashboard.quotes.details.withdrawHint')"
      @confirm="withdraw"
    />
  </div>
</template>
