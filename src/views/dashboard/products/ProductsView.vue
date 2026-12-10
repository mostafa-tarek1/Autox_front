<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import AddOfferDrawer from '@/components/dashboard/products/AddOfferDrawer.vue'
import AddProductsCard from '@/components/dashboard/products/AddProductsCard.vue'
import AlternativesDrawer from '@/components/dashboard/products/AlternativesDrawer.vue'
import ConfirmDeleteModal from '@/components/dashboard/products/ConfirmDeleteModal.vue'
import ExcelUploadModal from '@/components/dashboard/products/ExcelUploadModal.vue'
import ProductsSortSelect, {
  type ProductSort,
} from '@/components/dashboard/products/ProductsSortSelect.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import ProductsTable from '@/components/dashboard/products/ProductsTable.vue'
import { findOffer } from '@/components/dashboard/products/supplierProducts'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  deleteOffer,
  fetchOffers,
  OFFER_SEARCH_MAX,
  setOfferActive,
  toSupplierProduct,
  uploadOffersFile,
  type OfferSort,
  type SupplierOffer,
  type SupplierProduct,
} from '@/services/api/supplier/products'

/**
 * Supplier spare parts (754:15902): the supplier's offers (`GET supplier/offers`, 25 a page),
 * searched and ordered by the API (025 §8): «الأحدث» by when the offer was added, «الاقل سعرا» and
 * «الاعلى سعرا» by its price; «اختر» is the API's own order, the latest updated first. A new search
 * or order starts again from page 1.
 *
 * The switch pauses or resumes an offer, the trash deletes it, «اضافة عرض» sets its discount and
 * the Excel file is uploaded here, then followed on the review page.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const SEARCH_DELAY = 300
const API_SORT: Record<ProductSort, OfferSort> = {
  newest: 'newest',
  priceAsc: 'lowest',
  priceDesc: 'highest',
}

const query = ref('')
/** The search sent: the box's text once typing stops. */
const search = ref('')
const sort = ref<ProductSort | ''>('')
const page = ref(1)
const lastPage = ref(1)
const rows = ref<SupplierProduct[]>([])
const isLoading = ref(true)
const error = ref('')
/** Why the last switch, delete or upload failed. */
const actionError = ref('')

const isExcelOpen = ref(false)
const isUploading = ref(false)
const uploadError = ref('')
const deleteId = ref<number | null>(null)
const alternativesProduct = ref<SupplierProduct | null>(null)
const isAlternativesOpen = ref(false)
const offerId = ref<number | null>(null)
const isOfferOpen = ref(false)
const isOfferApplied = ref(false)
/** What the confirmation says after the discount was applied, stopped or removed. */
const offerResult = ref('')
const offerProduct = computed(() => rows.value.find((row) => row.id === offerId.value) ?? null)
/** Offers whose switch is on its way, so a double click sends one request. */
const switching = new Set<number>()

let generation = 0

async function load(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const { offers, meta } = await fetchOffers({
      page: page.value,
      search: search.value,
      sort: sort.value ? API_SORT[sort.value] : null,
    })
    if (current !== generation) {
      return
    }
    rows.value = offers.map(toSupplierProduct)
    lastPage.value = meta.last_page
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

onMounted(() => {
  void load()
  reopenAlternatives()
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

const emptyText = computed(() => {
  if (isLoading.value) {
    return t('dashboard.products.loading')
  }
  return search.value ? t('dashboard.products.noResults') : ''
})

function replaceRow(offer: SupplierOffer): void {
  const product = toSupplierProduct(offer)
  rows.value = rows.value.map((row) => (row.id === offer.id ? product : row))
}

async function setAvailability(id: number, available: boolean): Promise<void> {
  if (switching.has(id)) {
    return
  }
  switching.add(id)
  actionError.value = ''
  try {
    replaceRow((await setOfferActive(id, available)).data)
  } catch (caught) {
    actionError.value = errorMessage(caught)
  } finally {
    switching.delete(id)
  }
}

const isDeleteOpen = computed({
  get: () => deleteId.value !== null,
  set: (open) => {
    if (!open) {
      deleteId.value = null
    }
  },
})

async function confirmDelete(): Promise<void> {
  const id = deleteId.value
  if (id === null) {
    return
  }
  actionError.value = ''
  try {
    await deleteOffer(id)
    if (rows.value.length === 1 && page.value > 1) {
      page.value -= 1
    } else {
      await load()
    }
  } catch (caught) {
    actionError.value = errorMessage(caught)
  }
}

/** Reads of the alternatives panel's offer: only the latest one is shown. */
let alternativesRun = 0
/** The offer the panel opens on once it is read, back from adding alternatives. */
let reopenId: number | null = null

function openAlternatives(id: number): void {
  alternativesRun++
  reopenId = null
  alternativesProduct.value = rows.value.find((row) => row.id === id) ?? null
  isAlternativesOpen.value = true
}

/**
 * The panel's offer read by its id, since it may be on another page of the list: to open the panel
 * on it (`reopenId`), or again in a new language while the panel shows it.
 */
async function readAlternativesProduct(id: number): Promise<void> {
  const run = ++alternativesRun
  try {
    const product = await findOffer(id)
    const shown =
      reopenId === id || (isAlternativesOpen.value && alternativesProduct.value?.id === id)
    if (run === alternativesRun && product && shown) {
      alternativesProduct.value = product
      isAlternativesOpen.value = true
    }
  } catch {
    // The panel keeps the part it shows; back from adding, it is one click away.
  } finally {
    if (run === alternativesRun) {
      reopenId = null
    }
  }
}

/**
 * Back from adding alternatives (`?alternatives=<offer>`): the panel opens again on that offer.
 * The query is dropped once read.
 */
function reopenAlternatives(): void {
  const id = Number(route.query.alternatives)
  if (!Number.isInteger(id) || id <= 0) {
    return
  }
  void router.replace({ query: { ...route.query, alternatives: undefined } })
  reopenId = id
  void readAlternativesProduct(id)
}

/**
 * The API's labels (the parts' names, types and countries) come in the UI language: read the page
 * again when it changes, with its search, order and page, and the part the alternatives panel shows.
 */
watch(locale, () => {
  void load()
  const id = reopenId ?? (isAlternativesOpen.value ? alternativesProduct.value?.id : undefined)
  if (id) {
    void readAlternativesProduct(id)
  }
})

function addAlternative(method: 'manual' | 'catalog'): void {
  isAlternativesOpen.value = false
  const target = method === 'manual' ? 'dashboard-product-new' : 'dashboard-catalog'
  router.push({ name: target, query: { alternativeFor: alternativesProduct.value?.id } })
}

/** The edit page reads the offer by its id (`GET supplier/offers/{id}`), so a reload opens it too. */
function editProduct(id: number): void {
  router.push({ name: 'dashboard-product-new', query: { id } })
}

function openOffer(id: number): void {
  offerId.value = id
  isOfferOpen.value = true
}

const OFFER_RESULTS = {
  apply: 'dashboard.products.offer.applied',
  stop: 'dashboard.products.offer.stoppedDone',
  remove: 'dashboard.products.offer.removedDone',
} as const

function onOfferSaved(offer: SupplierOffer, action: keyof typeof OFFER_RESULTS): void {
  replaceRow(offer)
  offerResult.value = t(OFFER_RESULTS[action])
  isOfferApplied.value = true
}

/** Uploading reads the file only (025 §12): the review page shows its rows, then confirms or discards it. */
async function onExcelUploaded(file: File): Promise<void> {
  if (isUploading.value) {
    return
  }
  isUploading.value = true
  uploadError.value = ''
  try {
    const { data } = await uploadOffersFile(file)
    isExcelOpen.value = false
    await router.push({ name: 'dashboard-excel-review', query: { import: data.id } })
  } catch (caught) {
    uploadError.value =
      (caught instanceof ApiError && caught.fieldErrors.file?.[0]) || errorMessage(caught)
  } finally {
    isUploading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <AddProductsCard @excel="isExcelOpen = true" />

    <section class="flex flex-col gap-4" aria-labelledby="products-title">
      <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <h2 id="products-title" class="text-h3 text-ink">
          {{ t('dashboard.products.listTitle') }}
        </h2>
        <div class="flex flex-col gap-3 sm:flex-row sm:gap-6">
          <label
            class="flex h-[41px] w-full items-center gap-2 rounded-lg border-[0.5px] border-line bg-white p-2 focus-within:border-accent sm:w-[197px]"
          >
            <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
            <span class="sr-only">{{ t('dashboard.products.search') }}</span>
            <input
              v-model="query"
              type="search"
              :maxlength="OFFER_SEARCH_MAX"
              :placeholder="t('dashboard.products.search')"
              class="min-w-0 flex-1 bg-transparent text-body-sm text-ink outline-none placeholder:text-muted/50"
            />
          </label>
          <ProductsSortSelect v-model="sort" />
        </div>
      </header>

      <p
        v-if="actionError"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ actionError }}
      </p>
      <div
        v-if="error"
        class="flex flex-col items-center gap-4 rounded-2xl bg-white p-8 text-center"
        role="alert"
      >
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ error }}
        </p>
        <BaseButton variant="outline" @click="load">{{ t('dashboard.products.retry') }}</BaseButton>
      </div>
      <ProductsTable
        v-else
        :products="rows"
        :empty-text="emptyText"
        :aria-busy="isLoading || undefined"
        @edit="editProduct"
        @alternatives="openAlternatives"
        @offer="openOffer"
        @delete="deleteId = $event"
        @availability="setAvailability"
      />

      <BasePagination v-if="lastPage > 1" v-model="page" :total="lastPage" class="self-center" />
    </section>

    <ExcelUploadModal
      v-model:open="isExcelOpen"
      v-model:server-error="uploadError"
      :busy="isUploading"
      @upload="onExcelUploaded"
    />
    <ConfirmDeleteModal v-model:open="isDeleteOpen" @confirm="confirmDelete" />
    <AddOfferDrawer v-model:open="isOfferOpen" :product="offerProduct" @saved="onOfferSaved" />
    <ProductsSuccessModal v-model:open="isOfferApplied" :message="offerResult" />
    <AlternativesDrawer
      v-model:open="isAlternativesOpen"
      :product="alternativesProduct"
      @add-alternative="addAlternative"
    />
  </div>
</template>
