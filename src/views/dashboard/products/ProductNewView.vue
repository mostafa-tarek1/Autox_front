<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import FocusPageHeader from '@/components/dashboard/products/FocusPageHeader.vue'
import ProductForm from '@/components/dashboard/products/ProductForm.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import { findOffer, type ProductDraft } from '@/components/dashboard/products/supplierProducts'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import {
  createOffer,
  createPart,
  fetchAlternatives,
  fetchCatalogFilters,
  findCatalogPart,
  saveAlternatives,
  updateOffer,
  type CatalogFilters,
  type SupplierOffer,
  type SupplierProduct,
} from '@/services/api/supplier/products'

/**
 * "اضافة قطعة جديدة" (884:15299):
 * - a number the catalogue has gets the supplier's offer on that part (`POST supplier/offers`);
 * - any other number adds the part for the admin to review, with the offer (`POST supplier/parts`
 *   with the brand and country ids of `GET supplier/catalog/filters`, "هذا المنتج غير موجود
 *   بالكتالوج", Figma 1292:13033); a number found meanwhile (`409`) gets the offer on the existing
 *   part instead.
 * Also edits an offer (`?id=`, read with `GET supplier/offers/{id}`, Figma "تعديل" 1262:14485: the
 * price and the quantity only, `PUT supplier/offers/{id}`; `404` says it is not the supplier's)
 * and adds an alternative (`?alternativeFor=`): the API keeps catalogue parts as alternatives, so
 * the number must be in the catalogue, and the price and quantity typed have nowhere to go.
 *
 * The page is pre-rendered without its query: it reads it once mounted.
 */
type Field = 'partNumber' | 'name' | 'type' | 'countryId' | 'brandId' | 'price' | 'quantity'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()

const editId = ref<number | null>(null)
const alternativeFor = ref<number | null>(null)
const editing = ref<SupplierProduct | null>(null)
const state = ref<'form' | 'loading' | 'missing' | 'error'>('form')
const loadError = ref('')
const isSaving = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<Field, string>>>({})
const isSuccessOpen = ref(false)
const needsReview = ref(false)

function positive(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

const filters = ref<CatalogFilters | null>(null)
const filtersFailed = ref(false)
let filtersRun = 0

/** The form's lists (`GET supplier/catalog/filters`), for a new part only: an edit shows names. */
async function loadFilters(): Promise<void> {
  const run = ++filtersRun
  filtersFailed.value = false
  try {
    const loaded = await fetchCatalogFilters()
    if (run === filtersRun) {
      filters.value = loaded
    }
  } catch {
    if (run === filtersRun) {
      filtersFailed.value = true
    }
  }
}

/** Their names come in the UI language. */
watch(locale, () => {
  if (editId.value === null && (filters.value || filtersFailed.value)) {
    void loadFilters()
  }
})

let generation = 0

async function readQuery(): Promise<void> {
  const current = ++generation
  editId.value = positive(route.query.id)
  alternativeFor.value = positive(route.query.alternativeFor)
  editing.value = null
  formError.value = ''
  serverErrors.value = {}
  if (editId.value === null) {
    state.value = 'form'
    if (!filters.value) {
      void loadFilters()
    }
    return
  }
  state.value = 'loading'
  try {
    const offer = await findOffer(editId.value)
    if (current !== generation) {
      return
    }
    editing.value = offer
    state.value = offer ? 'form' : 'missing'
  } catch (caught) {
    if (current === generation) {
      loadError.value = errorMessage(caught)
      state.value = 'error'
    }
  }
}

onMounted(readQuery)
/** The same page opened again with another query (edit → new); not when leaving it. */
watch(
  () => route.query,
  () => {
    if (route.name === 'dashboard-product-new') {
      void readQuery()
    }
  },
)

const title = computed(() => {
  if (editId.value !== null) {
    return t('dashboard.products.editTitle')
  }
  return alternativeFor.value
    ? t('dashboard.products.newAlternativeTitle')
    : t('dashboard.products.newTitle')
})

const FIELDS: Record<string, Field> = {
  number: 'partNumber',
  part_id: 'partNumber',
  name: 'name',
  type: 'type',
  car_brand_id: 'brandId',
  brand: 'brandId',
  origin_country_id: 'countryId',
  origin: 'countryId',
  price: 'price',
  quantity: 'quantity',
}

/** The new offer: on the catalogue part, or with a part for the admin to review. */
async function addOffer(draft: ProductDraft): Promise<SupplierOffer> {
  const offer = { price: draft.price, quantity: draft.quantity }
  if (draft.partId) {
    return (await createOffer(draft.partId, offer)).data
  }
  try {
    return (
      await createPart({
        number: draft.partNumber,
        name: draft.name,
        type: draft.type,
        car_brand_id: draft.brandId,
        origin_country_id: draft.countryId,
        ...offer,
      })
    ).data
  } catch (caught) {
    const existing = caught instanceof ApiError ? caught.field<number>('part_id') : undefined
    if (caught instanceof ApiError && caught.status === 409 && existing) {
      return (await createOffer(existing, offer)).data
    }
    throw caught
  }
}

async function addAlternative(offerId: number, draft: ProductDraft): Promise<boolean> {
  const partId = draft.partId ?? (await findCatalogPart(draft.partNumber))?.id
  if (!partId) {
    serverErrors.value = { partNumber: t('dashboard.products.alternativeNotInCatalog') }
    return false
  }
  const current = await fetchAlternatives(offerId)
  await saveAlternatives(offerId, [...new Set([...current.map((part) => part.id), partId])])
  return true
}

async function save(draft: ProductDraft): Promise<void> {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  formError.value = ''
  serverErrors.value = {}
  needsReview.value = false
  try {
    if (editing.value) {
      await updateOffer(editing.value.id, { price: draft.price, quantity: draft.quantity })
    } else if (alternativeFor.value) {
      if (!(await addAlternative(alternativeFor.value, draft))) {
        return
      }
    } else {
      needsReview.value = (await addOffer(draft)).part.status === 'pending'
    }
    isSuccessOpen.value = true
  } catch (caught) {
    const found: Partial<Record<Field, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] ??= message
        }
      }
    }
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="page-container">
    <FocusPageHeader :title="title" :back="{ name: 'dashboard-products' }" />
    <div class="rounded-3xl bg-white p-5 shadow-card sm:p-8">
      <p
        v-if="state === 'loading'"
        class="p-8 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('dashboard.products.offerLoading') }}
      </p>
      <div
        v-else-if="state === 'missing' || state === 'error'"
        class="flex flex-col items-center gap-4 p-8 text-center"
        role="alert"
      >
        <p class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ state === 'missing' ? t('dashboard.products.offerMissing') : loadError }}
        </p>
        <BaseButton v-if="state === 'error'" variant="outline" @click="readQuery">{{
          t('dashboard.products.retry')
        }}</BaseButton>
      </div>
      <template v-else>
        <p v-if="formError" class="mb-4 text-caption text-error" role="alert">{{ formError }}</p>
        <ProductForm
          :key="editing?.id ?? 'new'"
          :initial="editing"
          :edit="Boolean(editing)"
          :reserved="editing?.reservedQuantity ?? 0"
          :busy="isSaving"
          :server-errors="serverErrors"
          :filters="filters"
          :filters-failed="filtersFailed"
          :submit-label="editing ? t('dashboard.products.edit') : t('dashboard.products.add')"
          @submit="save"
          @retry-filters="loadFilters"
        />
      </template>
    </div>
    <ProductsSuccessModal
      v-if="needsReview"
      v-model:open="isSuccessOpen"
      tone="review"
      :duration="2600"
      :message="t('dashboard.products.notInCatalog')"
      :description="t('dashboard.products.notInCatalogHint')"
      @closed="router.push({ name: 'dashboard-products' })"
    />
    <ProductsSuccessModal
      v-else
      v-model:open="isSuccessOpen"
      :message="
        editing ? t('dashboard.products.savedSuccess') : t('dashboard.products.addedSuccess')
      "
      @closed="router.push({ name: 'dashboard-products' })"
    />
  </div>
</template>
