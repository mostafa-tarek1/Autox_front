<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import offersHero from '@/assets/images/offers-hero.webp'
import OfferCard from '@/components/catalog/OfferCard.vue'
import { useAddedToCartToast } from '@/components/shop/useAddedToCartToast'
import BasePagination from '@/components/ui/BasePagination.vue'
import { fetchOffers, offerToProduct } from '@/services/api/catalog'
import { ApiError } from '@/services/api/client'
import { readStoredToken } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import type { Product } from '@/types/catalog'

/**
 * Offers page (Figma "العروض" 1167:8555): banner, search within the offers, a 3-column grid of
 * discounted offers (`GET catalog/offers`, 15 per page, biggest discount first). Each card is one
 * supplier's offer, so a part can appear more than once.
 */
const { t, locale } = useI18n()
const titleId = useId()
const cart = useCartStore()
const toast = useAddedToCartToast()

const query = ref('')
const search = refDebounced(query, 400)
const page = ref(1)
const products = ref<Product[]>([])
const total = ref(0)
const lastPage = ref(1)
const isLoading = ref(false)
const loadError = ref('')

let request = 0

async function load(): Promise<void> {
  const current = ++request
  isLoading.value = true
  loadError.value = ''
  try {
    const found = await fetchOffers({ search: search.value.trim() || undefined, page: page.value })
    if (current !== request) {
      return
    }
    products.value = found.offers.map((offer) => offerToProduct(offer.part, offer))
    total.value = found.meta.total
    lastPage.value = found.meta.last_page
  } catch (cause) {
    if (current === request) {
      products.value = []
      loadError.value = cause instanceof ApiError && cause.status ? cause.message : t('errors.network')
    }
  } finally {
    if (current === request) {
      isLoading.value = false
    }
  }
}

onMounted(() => {
  if (readStoredToken()) {
    void load()
    void cart.refresh()
  }
})
watch(page, () => void load())
watch(search, () => {
  if (page.value === 1) {
    void load()
  } else {
    page.value = 1
  }
})
watch(locale, () => void load())

function quantityOf(product: Product): number {
  return cart.lineForOffer(product.offerId)?.quantity ?? 0
}

async function updateQuantity(product: Product, next: number): Promise<void> {
  const line = cart.lineForOffer(product.offerId)
  if (line) {
    await cart.setQuantity(line.id, next)
    return
  }
  if (next > 0 && (await cart.add(product, next))) {
    toast.show()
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
          {{ t('offers.count', { count: total }) }}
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

    <p
      v-if="loadError || cart.error"
      class="w-full rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      {{ loadError || cart.error }}
    </p>
    <ul
      v-if="products.length"
      :aria-busy="isLoading"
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
    <p
      v-else-if="isLoading"
      class="w-full p-6 text-center text-body-md text-secondary"
      role="status"
    >
      {{ t('catalog.loading') }}
    </p>
    <p
      v-else-if="!loadError"
      class="w-full rounded-2xl bg-white p-6 text-center text-body-md text-muted"
    >
      {{ t('offers.empty') }}
    </p>

    <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" />
  </section>
</template>
