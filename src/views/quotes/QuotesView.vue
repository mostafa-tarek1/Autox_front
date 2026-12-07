<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import QuoteCancelDialog from '@/components/quotes/QuoteCancelDialog.vue'
import QuoteOffersModal from '@/components/quotes/QuoteOffersModal.vue'
import QuoteRequestCard from '@/components/quotes/QuoteRequestCard.vue'
import type { QuoteOffer, QuoteRequest } from '@/components/quotes/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import { acceptOffer, cancelRfq, fetchRfq, fetchRfqs, toQuoteRequest } from '@/services/api/rfqs'
import { mapWithLimit } from '@/services/api/types'

/**
 * The trader's quotation requests, newest first (20 per page). The list has no parts, so each
 * request is read on its own for its parts and offers. Accepting an offer creates an order and
 * opens its payment, which takes a bank transfer only.
 */
const { t, locale } = useI18n()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const { formatDateTime } = useDateTime()

const requests = ref<QuoteRequest[]>([])
const nextPage = ref<number | null>(1)
const isLoading = ref(true)
const error = ref('')

const selectedId = ref<string | null>(null)
const selected = computed(() => requests.value.find((item) => item.id === selectedId.value) ?? null)
const isOffersOpen = ref(false)
const accepting = ref<number | null>(null)
const offersError = ref('')

const cancelTarget = ref<QuoteRequest | null>(null)
const isCancelOpen = ref(false)
const isCancelling = ref(false)
const cancelError = ref('')

/** After these the request changed under the trader: read it again and show the new state. */
const STALE_CODES = [
  'offer_changed',
  'offer_not_available',
  'supplier_unavailable',
  'rfq_not_open',
  'rfq_offer_expired',
]

let generation = 0

async function loadMore(): Promise<void> {
  if (nextPage.value === null) {
    return
  }
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { rfqs, meta } = await fetchRfqs(nextPage.value)
    const details = await mapWithLimit(rfqs, 5, (entry) => fetchRfq(entry.reference))
    if (current !== generation) {
      return
    }
    requests.value = [
      ...requests.value,
      ...details.map((rfq) => toQuoteRequest(rfq, formatDateTime)),
    ]
    nextPage.value = meta.current_page < meta.last_page ? meta.current_page + 1 : null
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
  requests.value = []
  nextPage.value = 1
  void loadMore()
}

onMounted(reload)
/** Statuses come back in the request's language only. */
watch(locale, reload)

function replace(request: QuoteRequest): void {
  requests.value = requests.value.map((item) => (item.id === request.id ? request : item))
}

async function refresh(reference: string): Promise<void> {
  try {
    replace(toQuoteRequest(await fetchRfq(reference), formatDateTime))
  } catch {
    // The error already shown says what happened; the list stays as it was.
  }
}

function openOffers(request: QuoteRequest): void {
  selectedId.value = request.id
  offersError.value = ''
  isOffersOpen.value = true
}

/**
 * Accepts at the version the trader saw. If the supplier changed the offer meanwhile (`409
 * offer_changed`) nothing is accepted: the request is read again and the trader sees the new
 * prices before accepting again. Never retried on its own.
 */
async function accept(offer: QuoteOffer): Promise<void> {
  const request = selected.value
  if (!request || accepting.value !== null) {
    return
  }
  accepting.value = offer.id
  offersError.value = ''
  try {
    const result = await acceptOffer(request.id, offer.id, offer.version)
    await router.push({ name: 'checkout-payment', query: { order: result.order_reference } })
  } catch (caught) {
    offersError.value = errorMessage(caught)
    if (caught instanceof ApiError && caught.code && STALE_CODES.includes(caught.code)) {
      await refresh(request.id)
    }
  } finally {
    accepting.value = null
  }
}

function askCancel(request: QuoteRequest): void {
  cancelTarget.value = request
  cancelError.value = ''
  isCancelOpen.value = true
}

async function confirmCancel(): Promise<void> {
  const request = cancelTarget.value
  if (!request || isCancelling.value) {
    return
  }
  isCancelling.value = true
  cancelError.value = ''
  try {
    replace(toQuoteRequest(await cancelRfq(request.id), formatDateTime))
    isCancelOpen.value = false
  } catch (caught) {
    cancelError.value = errorMessage(caught)
    if (caught instanceof ApiError && caught.code === 'rfq_not_open') {
      await refresh(request.id)
    }
  } finally {
    isCancelling.value = false
  }
}
</script>

<template>
  <PageHero
    :title="t('quotes.title')"
    :breadcrumbs="[{ label: t('nav.home'), to: { name: 'home' } }, { label: t('nav.quotes') }]"
  />

  <div class="page-container flex flex-col gap-6 pt-10">
    <div class="flex justify-end">
      <BaseButton :to="{ name: 'quote-request' }">{{ t('quotes.newRequest') }}</BaseButton>
    </div>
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
        <QuoteRequestCard
          :request="request"
          :cancelling="isCancelling && cancelTarget?.id === request.id"
          @view-offers="openOffers"
          @cancel="askCancel"
        />
      </li>
    </ul>
    <p
      v-else-if="isLoading"
      class="rounded-3xl bg-white p-10 text-center text-body-md text-secondary"
      role="status"
    >
      {{ t('quotes.loading') }}
    </p>
    <div
      v-else-if="!error"
      class="flex flex-col items-center gap-4 rounded-3xl bg-white p-10 text-center"
    >
      <p class="text-body-md text-secondary">{{ t('quotes.empty') }}</p>
      <BaseButton :to="{ name: 'quote-request' }">{{ t('quotes.newRequest') }}</BaseButton>
    </div>
    <div v-if="nextPage !== null && (requests.length || error)" class="flex justify-center">
      <BaseButton variant="outline" :loading="isLoading" @click="loadMore">
        {{ error ? t('shop.payment.retry') : t('quotes.loadMore') }}
      </BaseButton>
    </div>
  </div>

  <QuoteOffersModal
    v-model:open="isOffersOpen"
    :request="selected"
    :accepting="accepting"
    :error="offersError"
    @accept="accept"
  />
  <QuoteCancelDialog
    v-model:open="isCancelOpen"
    :loading="isCancelling"
    :error="cancelError"
    @confirm="confirmCancel"
  />
</template>
