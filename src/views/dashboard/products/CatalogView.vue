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
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  createOffer,
  fetchAlternatives,
  fetchCatalogParts,
  priceInput,
  saveAlternatives,
  type CatalogPart,
} from '@/services/api/supplier/products'

/**
 * "اضافة قطع غيار" from the platform catalog (910:16426): the catalogue the API searches
 * (`GET supplier/catalog/parts`, 20 a page, by part number), pick parts and set a price for each,
 * and an optional available quantity as in the manual add. «اضافة» sends one `POST supplier/offers`
 * per part (the API has no bulk add), one after the other; those refused stay picked with the
 * server's reason.
 *
 * With `?alternativeFor=<offer>` the picked parts become that offer's alternatives
 * (`PUT supplier/offers/{id}/alternatives`, added to the ones it has): the API keeps parts only,
 * so the price and quantity are not asked for there.
 *
 * The sort control offers «الأحدث» only (`sort=newest`, the parts added last, 025 §8): catalogue
 * parts carry no price to sort by. The search stays a search (any spelling of part of the number,
 * or the name): the exact-number lookup (`number`) would miss a partial number.
 */
const { t } = useI18n()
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

interface Pick {
  part: CatalogPart
  selected: boolean
  price: string
  quantity: string
  /** The API's refusal of this part's price. */
  error?: string
}

/** Every part shown so far, by id, so a pick survives a new search or page. */
const selection = reactive<Record<number, Pick>>({})
/** Parts offered during this visit (`my_offer_id` as the API answered). */
const offeredNow = reactive<Record<number, number>>({})

const alternativeFor = computed(() => {
  const value = Number(route.query.alternativeFor)
  return Number.isInteger(value) && value > 0 ? value : null
})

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

onMounted(load)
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

const picked = computed(() => Object.values(selection).filter((pick) => pick.selected))

/** The supplier already offers it: one offer per part (an alternative can be any part). */
function isOffered(part: CatalogPart): boolean {
  return !alternativeFor.value && Boolean(offeredNow[part.id] ?? part.my_offer_id)
}

function entryFor(part: CatalogPart): CatalogPart {
  const offerId = offeredNow[part.id]
  return offerId ? { ...part, my_offer_id: offerId } : part
}

function priceError(id: number): string {
  const pick = selection[id]
  if (!pick?.selected || alternativeFor.value) {
    return ''
  }
  if (pick.error) {
    return pick.error
  }
  return showErrors.value && !priceInput(pick.price) ? t('dashboard.products.errors.price') : ''
}

async function addOffers(): Promise<void> {
  const failures: string[] = []
  let stopped = false
  for (const pick of picked.value) {
    if (stopped) {
      break
    }
    try {
      const { data } = await createOffer(pick.part.id, {
        price: priceInput(pick.price),
        quantity: pick.quantity ? Number(pick.quantity) : null,
      })
      offeredNow[pick.part.id] = data.id
      pick.selected = false
    } catch (caught) {
      const fieldError =
        caught instanceof ApiError
          ? (caught.fieldErrors.price?.[0] ?? caught.fieldErrors.quantity?.[0])
          : undefined
      pick.error = fieldError
      failures.push(`${pick.part.number}: ${fieldError ?? errorMessage(caught)}`)
      // Terms not accepted, account suspended, offline: every other part would fail the same way.
      stopped = !(caught instanceof ApiError) || caught.status === 403 || caught.status === 0
    }
  }
  if (failures.length) {
    formError.value = failures.join(' · ')
    return
  }
  isSuccessOpen.value = true
}

async function addAlternatives(offerId: number): Promise<void> {
  try {
    const current = await fetchAlternatives(offerId)
    const ids = [
      ...new Set([...current.map((part) => part.id), ...picked.value.map((pick) => pick.part.id)]),
    ]
    await saveAlternatives(offerId, ids)
    isSuccessOpen.value = true
  } catch (caught) {
    formError.value = errorMessage(caught)
  }
}

async function submit(): Promise<void> {
  if (isSubmitting.value) {
    return
  }
  showErrors.value = true
  for (const pick of picked.value) {
    pick.error = undefined
  }
  if (!picked.value.length) {
    formError.value = t('dashboard.products.errors.selectOne')
    return
  }
  if (!alternativeFor.value && picked.value.some((pick) => !priceInput(pick.price))) {
    formError.value = t('dashboard.products.errors.prices')
    return
  }
  formError.value = ''
  isSubmitting.value = true
  try {
    await (alternativeFor.value ? addAlternatives(alternativeFor.value) : addOffers())
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="page-container">
    <FocusPageHeader
      :title="t('dashboard.products.addTitle')"
      :back="{ name: 'dashboard-products' }"
    >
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

      <p class="text-body-md text-primary" aria-live="polite">
        {{ t('dashboard.products.selectedCount', { count: picked.length }) }}
      </p>
      <p class="-mt-2 text-caption text-secondary">{{ t('dashboard.products.quantityHint') }}</p>
      <p v-if="formError" class="text-caption text-error" role="alert">{{ formError }}</p>

      <div v-if="loadError" class="flex flex-col items-center gap-4 p-8 text-center" role="alert">
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ loadError }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('dashboard.products.retry') }}</BaseButton>
      </div>
      <p
        v-else-if="isLoading && !parts.length"
        class="p-8 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('dashboard.products.catalogLoading') }}
      </p>
      <p v-else-if="!parts.length" class="p-8 text-center text-body-md text-secondary">
        {{ search ? t('dashboard.products.noResults') : t('dashboard.products.catalogEmpty') }}
      </p>
      <ul v-else class="flex flex-col gap-4" :aria-busy="isLoading || undefined">
        <li v-for="part in parts" :key="part.id">
          <CatalogItemCard
            v-model:selected="selection[part.id]!.selected"
            v-model:price="selection[part.id]!.price"
            v-model:quantity="selection[part.id]!.quantity"
            :entry="entryFor(part)"
            :offered="isOffered(part)"
            :priced="!alternativeFor"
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
      :message="t('dashboard.products.addedSuccess')"
      @closed="router.push({ name: 'dashboard-products' })"
    />
  </div>
</template>
