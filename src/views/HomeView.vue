<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import CartRemoveIcon from '@/assets/icons/shopping-cart-remove-02--stroke-rounded.svg'

import BrandFilter from '@/components/catalog/BrandFilter.vue'
import ProductCard from '@/components/catalog/ProductCard.vue'
import SearchPanel from '@/components/catalog/SearchPanel.vue'
import SortMenu from '@/components/catalog/SortMenu.vue'
import HomeHero from '@/components/home/HomeHero.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useAddedToCartToast } from '@/components/shop/useAddedToCartToast'
import { useRecentSearches } from '@/composables/useRecentSearches'
import {
  fetchCatalogFilters,
  filterQuery,
  filtersToBrands,
  loadResultCards,
  partToProduct,
  searchParts,
  SORT_PARAM,
} from '@/services/api/catalog'
import { ApiError } from '@/services/api/client'
import { readStoredToken } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import type { CarBrand, CatalogFilter, Product, SortOption } from '@/types/catalog'

/**
 * Catalog search (spec 006): the search returns parts, and each part's offers («المورد N»,
 * cheapest first) become the result cards. Without a search term the page browses the catalog,
 * narrowed by the sidebar's brand, type and country. Loaded in the browser only (the page is
 * pre-rendered without a session), and again when the language changes: the API sends names in
 * one language.
 */
const { t, locale } = useI18n()
const suggestionsTitleId = useId()

const { recent, remember, forget } = useRecentSearches()
/** The design's order, cheapest first, sent as the API's `sort`. */
const sort = ref<SortOption>('priceAsc')
const page = ref(1)
const term = ref('')
/** Brand, type and country filter, sent as `car_brand_id`, `part_type`, `origin_country_id`. */
const brandSelection = ref<CatalogFilter | null>(null)
const brands = ref<CarBrand[]>([])
const results = ref<Product[]>([])
const suggestions = ref<Product[]>([])
const totalResults = ref(0)
const lastPage = ref(1)
const isLoading = ref(false)
/** Set once a load has answered: the pre-rendered page shows no "nothing found". */
const hasLoaded = ref(false)
const loadError = ref('')
const cart = useCartStore()
const toast = useAddedToCartToast()

const isEmpty = computed(
  () => hasLoaded.value && !isLoading.value && !loadError.value && !results.value.length,
)
/**
 * A search with no part shows "المنتج غير متوفر حاليا" and the API's suggestions instead. With a
 * sidebar filter on, the page keeps its sidebar (so the filter can be cleared) and says nothing
 * matches.
 */
const isUnavailable = computed(() => Boolean(term.value) && !brandSelection.value && isEmpty.value)

/**
 * The cart line a card shows and changes: the line of the offer it adds. A part-level card (an
 * alternative, a suggestion) adds its part's cheapest offer, which the cart remembers; before it
 * has added one, the part's line from «المورد 1», the cheapest offer, never another supplier's.
 */
function lineFor(product: Product | undefined) {
  if (!product) {
    return undefined
  }
  const offerId = cart.offerOf(product)
  return offerId !== undefined
    ? cart.lineForOffer(offerId)
    : cart.items.find(
        (item) => item.partNumber === product.partNumber && item.supplierPosition === 1,
      )
}

function quantityOf(product: Product | undefined): number {
  return lineFor(product)?.quantity ?? 0
}

function quantityById(id: string): number {
  const alternatives = results.value.flatMap((product) => product.alternatives ?? [])
  return quantityOf(alternatives.find((product) => product.id === id))
}

async function updateQuantity(product: Product, next: number): Promise<void> {
  const line = lineFor(product)
  if (line) {
    await cart.setQuantity(line.id, next)
    return
  }
  if (next > 0 && (await cart.add(product, next))) {
    toast.show()
  }
}

let request = 0

async function load(): Promise<void> {
  const current = ++request
  isLoading.value = true
  loadError.value = ''
  try {
    const found = await searchParts({
      search: term.value || undefined,
      sort: SORT_PARAM[sort.value],
      page: page.value,
      ...filterQuery(brandSelection.value),
    })
    const cards = await loadResultCards(found.parts)
    if (current !== request) {
      return
    }
    results.value = cards
    suggestions.value = found.suggestions.map(partToProduct)
    totalResults.value = found.meta.total
    lastPage.value = found.meta.last_page
  } catch (cause) {
    if (current === request) {
      results.value = []
      loadError.value = cause instanceof ApiError && cause.status ? cause.message : t('errors.network')
    }
  } finally {
    if (current === request) {
      isLoading.value = false
      hasLoaded.value = true
    }
  }
}

async function loadFilters(): Promise<void> {
  try {
    brands.value = filtersToBrands(await fetchCatalogFilters())
  } catch {
    brands.value = []
  }
}

/** An empty search clears the term: the page browses the catalog again. */
function search(value: string): void {
  if (value) {
    remember(value)
  }
  term.value = value
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
}

onMounted(() => {
  if (!readStoredToken()) {
    return
  }
  void loadFilters()
  void load()
  void cart.refresh()
})

watch(page, () => void load())
/** A new filter or order starts again from the first page. */
watch([brandSelection, sort], () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})
watch(locale, () => {
  void loadFilters()
  void load()
  void cart.refresh()
})
</script>

<template>
  <HomeHero />

  <div class="page-container relative z-10 -mt-16 sm:-mt-[108px]">
    <SearchPanel :recent="recent" @search="search" @remove-recent="forget" />
  </div>

  <div v-if="isUnavailable" class="page-container mt-10 flex flex-col gap-10 lg:mb-[42px]">
    <p
      role="status"
      class="flex items-center gap-3 rounded-xl bg-white p-3 text-h4 text-ink shadow-soft"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-surface">
        <CartRemoveIcon class="size-6 text-orange" aria-hidden="true" />
      </span>
      {{ t('unavailable.message') }}
    </p>

    <section
      v-if="suggestions.length"
      class="flex flex-col gap-6"
      :aria-labelledby="suggestionsTitleId"
    >
      <h2 :id="suggestionsTitleId" class="text-h3 text-ink">
        {{ t('unavailable.suggestions') }}
      </h2>
      <ul class="flex flex-col gap-4">
        <li v-for="product in suggestions" :key="product.id">
          <ProductCard
            :product="product"
            :quantity="quantityOf(product)"
            @update:quantity="updateQuantity(product, $event)"
          />
        </li>
      </ul>
    </section>
  </div>

  <div v-else class="page-container mt-[52px] flex flex-col gap-6 lg:flex-row lg:items-start">
    <BrandFilter
      v-model="brandSelection"
      :brands="brands"
      class="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:w-[292px] lg:shrink-0"
    />

    <section
      class="flex min-w-0 flex-1 flex-col items-center gap-5"
      aria-labelledby="results-title"
      :aria-busy="isLoading"
    >
      <header class="flex w-full items-center justify-between gap-4">
        <div class="flex flex-col gap-2">
          <h2 id="results-title" class="text-h3 text-ink">{{ t('catalog.results') }}</h2>
          <p class="text-body-sm text-muted">
            {{ t('catalog.resultsCount', { count: totalResults }) }}
          </p>
        </div>
        <SortMenu v-model="sort" />
      </header>

      <p
        v-if="loadError || cart.error"
        class="w-full rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        {{ loadError || cart.error }}
      </p>
      <p v-if="isLoading && !results.length" class="py-12 text-body-md text-secondary" role="status">
        {{ t('catalog.loading') }}
      </p>
      <p v-else-if="isEmpty" class="py-12 text-body-md text-secondary" role="status">
        {{ t('catalog.noResults') }}
      </p>

      <ul class="flex w-full flex-col gap-4" :class="isLoading && 'opacity-60'">
        <li v-for="product in results" :key="product.id">
          <ProductCard
            :product="product"
            :quantity="quantityOf(product)"
            :alternative-quantity="quantityById"
            @update:quantity="updateQuantity(product, $event)"
            @update:alternative-quantity="updateQuantity"
          />
        </li>
      </ul>

      <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" />
    </section>
  </div>
</template>
