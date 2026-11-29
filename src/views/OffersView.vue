<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import offersHero from '@/assets/images/offers-hero.webp'
import OfferCard from '@/components/catalog/OfferCard.vue'
import { useAddedToCartToast } from '@/components/shop/useAddedToCartToast'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { offerProducts, offerProductsTotal } from '@/mocks/catalog'
import { useCartStore } from '@/stores/cart'
import type { Product } from '@/types/catalog'

/** Offers page (Figma "العروض" 1167:8555): banner, search within the offers, a 3-column grid. */
const { t } = useI18n()
const localized = useLocalizedText()
const titleId = useId()
const cart = useCartStore()
const toast = useAddedToCartToast()

const query = ref('')
const page = ref(1)

const products = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) {
    return offerProducts
  }
  return offerProducts.filter(
    (product) =>
      product.partNumber.toLowerCase().includes(term) ||
      localized(product.title).toLowerCase().includes(term),
  )
})

function quantityOf(product: Product): number {
  return cart.items.find((item) => item.id === product.id)?.quantity ?? 0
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
</script>

<template>
  <section class="relative overflow-hidden bg-primary-deep">
    <img
      :src="offersHero"
      alt=""
      width="2172"
      height="724"
      fetchpriority="high"
      class="absolute inset-0 size-full object-cover object-left lg:object-center ltr:-scale-x-100"
    />
    <!-- Below lg the title would sit on the parts: a gradient from the text side keeps it legible. -->
    <div
      class="absolute inset-0 from-primary-deep from-35% via-primary-deep/80 to-primary-deep/10 lg:hidden ltr:bg-linear-to-r rtl:bg-linear-to-l"
      aria-hidden="true"
    />
    <div
      class="page-container relative flex min-h-[260px] items-center py-10 sm:min-h-[340px] lg:h-[431px] lg:items-start lg:py-0 lg:pt-[126px]"
    >
      <div class="flex max-w-[592px] flex-col gap-3 lg:ps-8">
        <h1
          class="text-[28px] leading-10 font-bold text-accent sm:text-[40px] sm:leading-[56px] lg:text-[48px] lg:leading-[72px]"
        >
          {{ t('offers.heroTitle') }}
        </h1>
        <p class="text-body-lg font-semibold text-white sm:text-h2">
          {{ t('offers.heroSubtitle') }}
        </p>
      </div>
    </div>
  </section>

  <section
    class="page-container mt-10 flex flex-col items-center gap-6 lg:mb-[5px]"
    :aria-labelledby="titleId"
  >
    <header class="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex flex-col gap-2">
        <h2 :id="titleId" class="text-h3 text-ink">{{ t('offers.title') }}</h2>
        <p class="text-body-sm text-muted">
          {{ t('offers.count', { count: offerProductsTotal }) }}
        </p>
      </div>
      <label
        class="flex h-[41px] w-full items-center gap-2 rounded-lg border-[0.5px] border-line bg-white p-2 focus-within:border-accent sm:w-[445px]"
      >
        <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
        <span class="sr-only">{{ t('offers.searchPlaceholder') }}</span>
        <input
          v-model="query"
          type="search"
          enterkeyhint="search"
          :placeholder="t('offers.searchPlaceholder')"
          class="w-full bg-transparent text-body-md text-ink outline-none placeholder:text-placeholder"
        />
      </label>
    </header>

    <ul
      v-if="products.length"
      class="grid w-full grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li v-for="product in products" :key="product.id">
        <OfferCard
          :product="product"
          :quantity="quantityOf(product)"
          @update:quantity="updateQuantity(product, $event)"
        />
      </li>
    </ul>
    <p v-else class="w-full rounded-2xl bg-white p-6 text-center text-body-md text-muted">
      {{ t('offers.empty') }}
    </p>

    <BasePagination v-if="products.length" v-model="page" :total="20" />
  </section>
</template>
