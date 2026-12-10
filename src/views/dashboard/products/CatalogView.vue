<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import CatalogItemCard from '@/components/dashboard/products/CatalogItemCard.vue'
import FocusPageHeader from '@/components/dashboard/products/FocusPageHeader.vue'
import ProductsSortSelect, {
  type ProductSort,
} from '@/components/dashboard/products/ProductsSortSelect.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import { findOffer, useModeTitle } from '@/components/dashboard/products/supplierProducts'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  addAlternatives,
  ALTERNATIVES_MAX,
  BULK_OFFERS_MAX,
  createOffers,
  fetchCatalogParts,
  priceInput,
  type CatalogPart,
  type OfferLine,
  type SupplierProduct,
} from '@/services/api/supplier/products'

/**
 * "اضافة قطع غيار" from the platform catalog (910:16426): the catalogue the API searches
 * (`GET supplier/catalog/parts`, 20 a page, by part number), pick parts and set a price for each,
 * and an optional available quantity as in the manual add. «اضافة» sends them together
 * (`POST supplier/offers/bulk`, 025 §13, 50 a request): each part is added or refused on its own.
 * A refused part stays picked with the API's reason; one the supplier already offers is unpicked
 * and links to that offer instead.
 *
 * With `?alternativeFor=<offer>` the picked parts become that offer's alternatives, each with the
 * supplier's price and optional quantity (`POST supplier/offers/{id}/alternatives`, 025 §14: the
 * supplier's offer on each part is created or changed, all or nothing). The title names the
 * offer's part (`GET supplier/offers/{id}`), which is not offered as its own alternative. Once
 * added, the products list opens that offer's alternatives again.
 *
 * The sort control offers «الأحدث» only (`sort=newest`, the parts added last, 025 §8): catalogue
 * parts carry no price to sort by. The search stays a search (any spelling of part of the number,
 * or the name): the exact-number lookup (`number`) would miss a partial number.
 *
 * The page is pre-rendered without its query: it reads it once mounted.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const SEARCH_DELAY = 300
const SORTS: ProductSort[] = ['newest']

const query = ref('')
const search = ref('')
const sort = ref<ProductSort | ''>('')
const page = ref(1)
const lastPage = ref(1)
const parts = ref<CatalogPart[]>([])
const isLoading = ref(true)
const loadError = ref('')
const showErrors = ref(false)
const isSubmitting = ref(false)
const isSuccessOpen = ref(false)
const formError = ref('')
/** The API's count of the offers added, when some parts were refused. */
const addedMessage = ref('')

interface Pick {
  part: CatalogPart
  selected: boolean
  price: string
  quantity: string
  /** The API's refusal of this part. */
  error?: string
}

/** Every part shown so far, by id, so a pick survives a new search or page. */
const selection = reactive<Record<number, Pick>>({})
/** Parts offered during this visit, or found offered already (`my_offer_id` as the API answered). */
const offeredNow = reactive<Record<number, number>>({})

/** The offer gaining alternatives (`?alternativeFor=`), and that offer as the list shows it. */
const alternativeFor = ref<number | null>(null)
const baseOffer = ref<SupplierProduct | null>(null)
const baseError = ref('')

useModeTitle(() => (alternativeFor.value ? 'dashboardCatalogAlternatives' : 'dashboardCatalog'))

const title = computed(() => {
  if (!alternativeFor.value) {
    return t('dashboard.products.addTitle')
  }
  return baseOffer.value
    ? t('dashboard.products.addAlternativesFor', { part: baseOffer.value.name })
    : t('dashboard.products.addAlternatives')
})

/** Where «رجوع» and a successful add lead: back to the alternatives panel in alternative mode. */
const productsPage = computed(() =>
  alternativeFor.value
    ? { name: 'dashboard-products', query: { alternatives: alternativeFor.value } }
    : { name: 'dashboard-products' },
)

/** An offer's own part is never its alternative. */
const shownParts = computed(() => parts.value.filter((part) => part.id !== baseOffer.value?.partId))

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  loadError.value = ''
  try {
    const answer = await fetchCatalogParts({
      page: page.value,
      search: search.value,
      sort: sort.value === 'newest' ? 'newest' : null,
    })
    if (current !== generation) {
      return
    }
    for (const part of answer.parts) {
      selection[part.id] ??= { part, selected: false, price: '0', quantity: '' }
    }
    parts.value = answer.parts
    lastPage.value = answer.meta.last_page
  } catch (caught) {
    if (current === generation) {
      loadError.value = errorMessage(caught)
    }
  } finally {
    if (current === generation) {
      isLoading.value = false
    }
  }
}

let baseRun = 0

async function loadBaseOffer(id: number): Promise<void> {
  const run = ++baseRun
  try {
    const offer = await findOffer(id)
    if (run !== baseRun) {
      return
    }
    baseOffer.value = offer
    baseError.value = offer ? '' : t('dashboard.products.offerMissing')
    if (offer && selection[offer.partId]) {
      // Picked before it was known to be the offer's own part, which is now hidden.
      selection[offer.partId]!.selected = false
    }
  } catch (caught) {
    if (run === baseRun) {
      baseError.value = errorMessage(caught)
    }
  }
}

onMounted(() => {
  const value = Number(route.query.alternativeFor)
  alternativeFor.value = Number.isInteger(value) && value > 0 ? value : null
  void load()
  if (alternativeFor.value) {
    void loadBaseOffer(alternativeFor.value)
  }
})
watch(page, load)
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

/**
 * The API's labels (the parts' names and countries) come in the UI language: read the page again
 * when it changes, with its search, order and page, and the offer gaining alternatives. The picks,
 * prices and quantities are kept by part.
 */
watch(locale, () => {
  void load()
  if (alternativeFor.value) {
    void loadBaseOffer(alternativeFor.value)
  }
})

const picked = computed(() => Object.values(selection).filter((pick) => pick.selected))

function myOfferOn(part: CatalogPart): number | null {
  return offeredNow[part.id] ?? part.my_offer_id
}

/** The supplier already offers it: one offer per part (an alternative can be any part). */
function isOffered(part: CatalogPart): boolean {
  return !alternativeFor.value && Boolean(myOfferOn(part))
}

function entryFor(part: CatalogPart): CatalogPart {
  const offerId = offeredNow[part.id]
  return offerId ? { ...part, my_offer_id: offerId } : part
}

function priceError(id: number): string {
  const pick = selection[id]
  if (!pick?.selected) {
    return ''
  }
  if (pick.error) {
    return pick.error
  }
  return showErrors.value && !priceInput(pick.price) ? t('dashboard.products.errors.price') : ''
}

/** A blank quantity is left out: not stated on a new offer, kept on one the supplier has. */
function lineFor(pick: Pick): OfferLine {
  return {
    part_id: pick.part.id,
    price: priceInput(pick.price),
    ...(pick.quantity ? { quantity: Number(pick.quantity) } : {}),
  }
}

/**
 * A `422` on single lines (`offers.3.price`, `alternatives.0.quantity`): each message goes on its
 * pick, and the list of them («number: message») is returned.
 */
function lineErrors(caught: ApiError, list: 'offers' | 'alternatives', lines: Pick[]): string[] {
  const failures: string[] = []
  const pattern = new RegExp(`^${list}\\.(\\d+)\\.`)
  for (const [key, messages] of Object.entries(caught.fieldErrors)) {
    const index = pattern.exec(key)?.[1]
    const pick = index === undefined ? undefined : lines[Number(index)]
    if (pick && messages[0]) {
      pick.error ??= messages[0]
      failures.push(`${pick.part.number}: ${messages[0]}`)
    }
  }
  return failures
}

/** Why a whole request was refused: its lines, the list itself, or the API's message. */
function requestErrors(caught: unknown, list: 'offers' | 'alternatives', lines: Pick[]): string[] {
  if (!(caught instanceof ApiError)) {
    return [errorMessage(caught)]
  }
  const failures = lineErrors(caught, list, lines)
  return failures.length ? failures : [caught.fieldErrors[list]?.[0] ?? errorMessage(caught)]
}

async function addOffers(): Promise<void> {
  const picks = picked.value
  const failures: string[] = []
  const added: string[] = []
  for (let start = 0; start < picks.length; start += BULK_OFFERS_MAX) {
    const batch = picks.slice(start, start + BULK_OFFERS_MAX)
    try {
      const { message, data } = await createOffers(batch.map(lineFor))
      if (data.created.length) {
        added.push(message)
      }
      for (const offer of data.created) {
        offeredNow[offer.part.id] = offer.id
        const pick = selection[offer.part.id]
        if (pick) {
          pick.selected = false
        }
      }
      for (const refusal of data.rejected) {
        const pick = selection[refusal.part_id]
        if (!pick) {
          continue
        }
        if (refusal.code === 'already_offered' && refusal.offer_id) {
          // One offer per part: the card locks and links to the one the supplier has.
          offeredNow[refusal.part_id] = refusal.offer_id
          pick.selected = false
        } else {
          pick.error = refusal.reason
        }
        failures.push(`${pick.part.number}: ${refusal.reason}`)
      }
    } catch (caught) {
      failures.push(...requestErrors(caught, 'offers', batch))
      // Terms not accepted, account suspended, offline: every other batch would fail the same way.
      if (!(caught instanceof ApiError) || caught.status === 403 || caught.status === 0) {
        break
      }
    }
  }
  if (failures.length) {
    addedMessage.value = added.join(' ')
    formError.value = failures.join(' · ')
    return
  }
  isSuccessOpen.value = true
}

async function addAsAlternatives(offerId: number): Promise<void> {
  const picks = picked.value
  try {
    await addAlternatives(offerId, picks.map(lineFor))
    isSuccessOpen.value = true
  } catch (caught) {
    // All or nothing: the parts that cannot be alternatives are named (`part_ids`).
    const refused = caught instanceof ApiError ? (caught.field<number[]>('part_ids') ?? []) : []
    for (const id of refused) {
      const pick = selection[id]
      if (pick) {
        pick.error = t('dashboard.products.alternativeRefused')
      }
    }
    formError.value = requestErrors(caught, 'alternatives', picks).join(' · ')
  }
}

async function submit(): Promise<void> {
  if (isSubmitting.value) {
    return
  }
  showErrors.value = true
  addedMessage.value = ''
  for (const pick of picked.value) {
    pick.error = undefined
  }
  if (!picked.value.length) {
    formError.value = t('dashboard.products.errors.selectOne')
    return
  }
  if (picked.value.some((pick) => !priceInput(pick.price))) {
    formError.value = t('dashboard.products.errors.prices')
    return
  }
  if (alternativeFor.value && picked.value.length > ALTERNATIVES_MAX) {
    formError.value = t('dashboard.products.errors.alternativesMax', { max: ALTERNATIVES_MAX })
    return
  }
  formError.value = ''
  isSubmitting.value = true
  try {
    await (alternativeFor.value ? addAsAlternatives(alternativeFor.value) : addOffers())
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="page-container">
    <FocusPageHeader :title="title" :number="baseOffer?.partNumber" :back="productsPage">
      <template #action>
        <BaseButton class="w-[115px] px-10" :loading="isSubmitting" @click="submit">{{
          t('dashboard.products.add')
        }}</BaseButton>
      </template>
    </FocusPageHeader>

    <section
      class="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-card sm:p-8"
      aria-labelledby="catalog-search-title"
    >
      <div class="flex flex-col gap-2">
        <h2 id="catalog-search-title" class="text-h4 text-ink">
          {{ t('dashboard.products.catalogSearch') }}
        </h2>
        <div class="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
          <label
            class="flex h-12 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 focus-within:border-accent"
          >
            <SearchIcon class="size-4 shrink-0 text-ink" aria-hidden="true" />
            <span class="sr-only">{{ t('dashboard.products.catalogPlaceholder') }}</span>
            <input
              v-model="query"
              type="search"
              :placeholder="t('dashboard.products.catalogPlaceholder')"
              class="min-w-0 flex-1 bg-transparent text-body-sm text-ink outline-none placeholder:text-ink/60"
            />
          </label>
          <ProductsSortSelect v-model="sort" :options="SORTS" />
        </div>
      </div>

      <p
        v-if="baseError"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ baseError }}
      </p>
      <p class="text-body-md text-primary" aria-live="polite">
        {{ t('dashboard.products.selectedCount', { count: picked.length }) }}
      </p>
      <p class="-mt-2 text-caption text-secondary">{{ t('dashboard.products.quantityHint') }}</p>
      <p v-if="addedMessage" class="text-caption text-success" role="status">{{ addedMessage }}</p>
      <p v-if="formError" class="text-caption text-error" role="alert">{{ formError }}</p>

      <div v-if="loadError" class="flex flex-col items-center gap-4 p-8 text-center" role="alert">
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ loadError }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('dashboard.products.retry') }}</BaseButton>
      </div>
      <p
        v-else-if="isLoading && !shownParts.length"
        class="p-8 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('dashboard.products.catalogLoading') }}
      </p>
      <p v-else-if="!shownParts.length" class="p-8 text-center text-body-md text-secondary">
        {{ search ? t('dashboard.products.noResults') : t('dashboard.products.catalogEmpty') }}
      </p>
      <ul v-else class="flex flex-col gap-4" :aria-busy="isLoading || undefined">
        <li v-for="part in shownParts" :key="part.id">
          <CatalogItemCard
            v-model:selected="selection[part.id]!.selected"
            v-model:price="selection[part.id]!.price"
            v-model:quantity="selection[part.id]!.quantity"
            :entry="entryFor(part)"
            :offered="isOffered(part)"
            :updates-offer="Boolean(alternativeFor && myOfferOn(part))"
            :error="priceError(part.id)"
          />
        </li>
      </ul>

      <BasePagination
        v-if="lastPage > 1"
        v-model="page"
        :total="lastPage"
        class="mt-4 self-center"
      />
    </section>

    <ProductsSuccessModal
      v-model:open="isSuccessOpen"
      :message="
        alternativeFor
          ? t('dashboard.products.alternativesAdded')
          : t('dashboard.products.addedSuccess')
      "
      @closed="router.push(productsPage)"
    />
  </div>
</template>
