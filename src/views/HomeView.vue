<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import CartRemoveIcon from '@/assets/icons/shopping-cart-remove-02--stroke-rounded.svg'

import BrandFilter from '@/components/catalog/BrandFilter.vue'
import ProductCard from '@/components/catalog/ProductCard.vue'
import SearchPanel from '@/components/catalog/SearchPanel.vue'
import SortMenu from '@/components/catalog/SortMenu.vue'
import HomeHero from '@/components/home/HomeHero.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useAddedToCartToast } from '@/components/shop/useAddedToCartToast'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { carBrands, recentSearches, searchResults, unavailableSuggestions } from '@/mocks/catalog'
import { useCartStore } from '@/stores/cart'
import type { CatalogFilter, Product, SortOption } from '@/types/catalog'

const { t } = useI18n()
const localized = useLocalizedText()
const suggestionsTitleId = useId()

const recent = ref([...recentSearches])
const sort = ref<SortOption>('priceAsc')
const page = ref(1)
/** Brand, type and country filter, sent as `car_brand_id`, `part_type`, `origin_country_id`. */
const brandSelection = ref<CatalogFilter | null>(null)
const cart = useCartStore()
const toast = useAddedToCartToast()

function quantityById(id: string): number {
  return cart.items.find((item) => item.id === id)?.quantity ?? 0
}

function quantityOf(product: Product): number {
  return quantityById(product.id)
}

function updateQuantity(product: Product, next: number): void {
  const current = quantityOf(product)
  if (next > current) {
    cart.add(product, next - current)
    toast.show()
  } else {
    cart.setQuantity(product.id, next)
  }
}

const totalResults = 300

/**
 * A search with no matching part shows the "المنتج غير متوفر حاليا" notice and other suggestions
 * (Figma "غير متوفر" 1167:10667) instead of the brand filter and results. Mock rule for the UI
 * phase: the term must match a mocked part number or name.
 */
const isUnavailable = ref(false)

function search(term: string): void {
  const needle = term.toLowerCase()
  isUnavailable.value = !searchResults.some(
    (product) =>
      product.partNumber.toLowerCase().includes(needle) ||
      localized(product.title).toLowerCase().includes(needle),
  )
}
</script>

<template>
  <HomeHero />

  <div class="page-container relative z-10 -mt-16 sm:-mt-[108px]">
    <SearchPanel :recent="recent" @search="search" @remove-recent="recent.splice($event, 1)" />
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

    <section class="flex flex-col gap-6" :aria-labelledby="suggestionsTitleId">
      <h2 :id="suggestionsTitleId" class="text-h3 text-ink">
        {{ t('unavailable.suggestions') }}
      </h2>
      <ul class="flex flex-col gap-4">
        <li v-for="product in unavailableSuggestions" :key="product.id">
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
      :brands="carBrands"
      class="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:w-[292px] lg:shrink-0"
    />

    <section
      class="flex min-w-0 flex-1 flex-col items-center gap-5"
      aria-labelledby="results-title"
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

      <ul class="flex w-full flex-col gap-4">
        <li v-for="product in searchResults" :key="product.id">
          <ProductCard
            :product="product"
            :quantity="quantityOf(product)"
            :alternative-quantity="quantityById"
            @update:quantity="updateQuantity(product, $event)"
            @update:alternative-quantity="updateQuantity"
          />
        </li>
      </ul>

      <BasePagination v-model="page" :total="20" />
    </section>
  </div>
</template>
