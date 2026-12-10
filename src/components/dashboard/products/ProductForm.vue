<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import {
  findCatalogPart,
  priceInput,
  type CatalogFilters,
  type CatalogPart,
  type SupplierProduct,
} from '@/services/api/supplier/products'
import { PART_TYPES, type PartType } from '@/types/catalog'

import type { ProductDraft } from './supplierProducts'

/**
 * Manual add / edit form (884:15299, edit 1262:14485): part number, name, type, country of origin,
 * car brand, the price before VAT and the optional available quantity.
 * - The types, countries and car brands are the API's lists (`filters`: the page reads
 *   `GET supplier/catalog/filters`); a new part is sent with the country's and the brand's ids,
 *   which the supplier picks (no preset choice).
 * - A part number the catalog already has (`GET supplier/catalog/parts?number=`, asked once typing
 *   stops) brings its name, type, country and brand, read-only; the offer is then added on that
 *   part. Another number gives back the name typed before.
 * - Editing (`edit`) changes the offer only: the price and the quantity.
 * - While direct purchases hold some of it (`reserved`), the quantity field is what is left to sell
 *   and a line under it reads «متاح N + محجوز M بانتظار الدفع» (C-266). Only the supplier sees
 *   quantities; traders only see whether a part is in stock (C-263).
 *
 * A part's brand and country come as names: shown as the list's entry with that name, or as the
 * name itself when the list has none (it is never sent then).
 */
type Field = 'partNumber' | 'name' | 'type' | 'countryId' | 'brandId' | 'price' | 'quantity'
/** A list entry's id, or `name:<name>` for a name the API sent that the list lacks. */
type Choice = number | string

const props = withDefaults(
  defineProps<{
    initial?: SupplierProduct | null
    submitLabel: string
    edit?: boolean
    reserved?: number
    busy?: boolean
    /** The API's refusals (422), by field. */
    serverErrors?: Partial<Record<Field, string>>
    /** `GET supplier/catalog/filters`, read by the page for a new part; `null` until then. */
    filters?: CatalogFilters | null
    /** The lists could not be read: the form offers to read them again (`retryFilters`). */
    filtersFailed?: boolean
  }>(),
  {
    initial: null,
    reserved: 0,
    busy: false,
    serverErrors: () => ({}),
    filters: null,
    filtersFailed: false,
  },
)
const emit = defineEmits<{ submit: [draft: ProductDraft]; retryFilters: [] }>()
const { t, locale } = useI18n()
const LOOKUP_DELAY = 400
const API_NAME = 'name:'

interface Named {
  id: number
  name: string
}

/** The entry of `list` named `name` (without case), else the name itself; `null` without one. */
function choiceFor(list: Named[] | undefined, name: string | null | undefined): Choice | null {
  const wanted = name?.trim()
  if (!wanted) {
    return null
  }
  const found = list?.find((entry) => entry.name.trim().toLowerCase() === wanted.toLowerCase())
  return found ? found.id : `${API_NAME}${wanted}`
}

/** The page keys the form by the offer, so the initial values are read once. */
const form = reactive({
  partNumber: props.initial?.partNumber ?? '',
  name: props.initial?.name ?? '',
  type: (props.initial ? props.initial.type : 'original') as PartType | null,
  countryId: choiceFor(undefined, props.initial?.origin),
  brandId: choiceFor(undefined, props.initial?.brand),
  price: props.initial ? props.initial.priceText : '0',
  quantity: props.initial?.quantity != null ? String(props.initial.quantity) : '',
})
const submitted = ref(false)

/** A name shown before the lists came becomes their entry once they do. */
function resolve(list: Named[], value: Choice | null): Choice | null {
  return typeof value === 'string' ? choiceFor(list, value.slice(API_NAME.length)) : value
}

watch(
  () => props.filters,
  (loaded) => {
    if (loaded) {
      form.countryId = resolve(loaded.origin_countries, form.countryId)
      form.brandId = resolve(loaded.car_brands, form.brandId)
    }
  },
  { immediate: true },
)

/** The catalogue part with the typed number, looked up once typing stops (new parts only). */
const catalogPart = ref<CatalogPart | null>(null)
let lookupTimer: ReturnType<typeof setTimeout> | undefined
let lookupRun = 0

watch(
  () => form.partNumber,
  (number) => {
    clearTimeout(lookupTimer)
    const run = ++lookupRun
    catalogPart.value = null
    if (props.edit || !number.trim()) {
      return
    }
    lookupTimer = setTimeout(async () => {
      try {
        const part = await findCatalogPart(number)
        if (run === lookupRun) {
          catalogPart.value = part
        }
      } catch {
        // Not known yet: saving asks the API, which points to an existing part (409).
      }
    }, LOOKUP_DELAY)
  },
)
onBeforeUnmount(() => clearTimeout(lookupTimer))

/** Name, type, country and brand come from the catalog for a known part, and never change on edit. */
const lockedFromCatalog = computed(() => props.edit || Boolean(catalogPart.value))
/** The name typed before a catalogue part replaced it, given back when the number changes. */
let typedName = ''

watch(catalogPart, (part, previous) => {
  if (part) {
    if (!previous) {
      typedName = form.name
    }
    form.name = part.name || form.name
    form.type = part.type ?? form.type
    form.countryId = choiceFor(props.filters?.origin_countries, part.origin) ?? form.countryId
    form.brandId = choiceFor(props.filters?.car_brands, part.brand) ?? form.brandId
  } else if (previous) {
    // Another number: the catalogue's name, and a country or brand only it had, are not the new part's.
    form.name = typedName
    form.countryId = typeof form.countryId === 'number' ? form.countryId : null
    form.brandId = typeof form.brandId === 'number' ? form.brandId : null
  }
})

/**
 * The same offer read again by the page (in another language): the fields it locks take its labels.
 * The price and quantity typed stay.
 */
watch(
  () => props.initial,
  (offer, previous) => {
    if (offer && previous && offer.id === previous.id) {
      form.name = offer.name
      form.type = offer.type
      form.countryId = choiceFor(props.filters?.origin_countries, offer.origin)
      form.brandId = choiceFor(props.filters?.car_brands, offer.brand)
    }
  },
)

/** A catalogue part found by its number is looked up again in a new language, for its labels. */
watch(locale, async () => {
  if (props.edit || !catalogPart.value) {
    return
  }
  clearTimeout(lookupTimer)
  const run = ++lookupRun
  try {
    const part = await findCatalogPart(form.partNumber)
    if (run === lookupRun && part) {
      catalogPart.value = part
    }
  } catch {
    // The part keeps the labels it shows.
  }
})

function choices(list: Named[] | undefined, value: Choice | null) {
  const entries = (list ?? []).map((entry): { value: Choice; label: string } => ({
    value: entry.id,
    label: entry.name,
  }))
  return typeof value === 'string'
    ? [...entries, { value, label: value.slice(API_NAME.length) }]
    : entries
}

const typeOptions = computed(() =>
  props.filters?.part_types.length
    ? props.filters.part_types.map(({ value, label }) => ({ value, label }))
    : PART_TYPES.map((type) => ({ value: type, label: t(`catalog.partTypes.${type}`) })),
)
const countryOptions = computed(() => choices(props.filters?.origin_countries, form.countryId))
const brandOptions = computed(() => choices(props.filters?.car_brands, form.brandId))

const localErrors = computed<Partial<Record<Field, string>>>(() => {
  if (!submitted.value) {
    return {}
  }
  const quantity = Number(form.quantity)
  const locked = lockedFromCatalog.value
  const local = {
    partNumber: form.partNumber.trim() ? '' : t('dashboard.products.errors.partNumber'),
    name: locked || form.name.trim() ? '' : t('dashboard.products.errors.name'),
    type: locked || form.type ? '' : t('dashboard.products.errors.type'),
    countryId:
      locked || typeof form.countryId === 'number' ? '' : t('dashboard.products.errors.country'),
    brandId: locked || typeof form.brandId === 'number' ? '' : t('dashboard.products.errors.brand'),
    price: priceInput(form.price) ? '' : t('dashboard.products.errors.price'),
    quantity:
      !form.quantity || (Number.isInteger(quantity) && quantity >= 0)
        ? ''
        : t('dashboard.products.errors.quantity'),
  }
  return Object.fromEntries(Object.entries(local).filter(([, message]) => message))
})
const errors = computed(() => ({ ...props.serverErrors, ...localErrors.value }))

/** The list's id, sent for a part the catalogue lacks only. */
function listId(value: Choice | null): number | null {
  return !lockedFromCatalog.value && typeof value === 'number' ? value : null
}

function submit(): void {
  submitted.value = true
  if (Object.keys(localErrors.value).length || props.busy) {
    return
  }
  emit('submit', {
    partNumber: form.partNumber.trim(),
    name: form.name.trim(),
    type: lockedFromCatalog.value ? null : form.type,
    brandId: listId(form.brandId),
    countryId: listId(form.countryId),
    price: priceInput(form.price),
    quantity: form.quantity ? Number(form.quantity) : null,
    partId: catalogPart.value?.id ?? null,
  })
}

function sanitizePrice(value: string): string {
  return value.replace(/[^\d.]/g, '')
}

function sanitizeQuantity(value: string): string {
  return value.replace(/\D/g, '')
}
</script>

<template>
  <form class="flex flex-col gap-4 [&_label]:text-muted" novalidate @submit.prevent="submit">
    <TextField
      surface
      v-model="form.partNumber"
      :label="t('dashboard.products.columns.partNumber')"
      placeholder="04465-0K240"
      sample-placeholder
      dir="ltr"
      class="rtl:text-right placeholder:text-ink/60!"
      :disabled="edit"
      :error="errors.partNumber"
    />
    <TextField
      surface
      v-model="form.name"
      :label="t('dashboard.products.columns.name')"
      :placeholder="t('dashboard.products.namePlaceholder')"
      sample-placeholder
      class="placeholder:text-ink/60!"
      :disabled="lockedFromCatalog"
      :error="errors.name"
    />
    <p
      v-if="lockedFromCatalog"
      class="flex items-center gap-2 rounded-lg bg-surface p-2 text-body-sm text-secondary"
      role="status"
    >
      <InfoIcon class="size-4 shrink-0 text-primary" aria-hidden="true" />
      {{ edit ? t('dashboard.products.editHint') : t('dashboard.products.fromCatalogHint') }}
    </p>
    <p
      v-if="filtersFailed && !lockedFromCatalog"
      class="flex flex-wrap items-center gap-2 text-caption text-error"
      role="alert"
    >
      {{ t('dashboard.products.filtersFailed') }}
      <button type="button" class="text-primary underline" @click="emit('retryFilters')">
        {{ t('dashboard.products.retry') }}
      </button>
    </p>
    <SelectField
      v-model="form.type"
      :options="typeOptions"
      :label="t('dashboard.products.columns.type')"
      :placeholder="t('form.choose')"
      :disabled="lockedFromCatalog"
      :error="errors.type"
      surface
    />
    <SelectField
      v-model="form.countryId"
      :options="countryOptions"
      :label="t('dashboard.products.country')"
      :placeholder="t('form.choose')"
      :disabled="lockedFromCatalog"
      :error="errors.countryId"
      surface
    />
    <SelectField
      v-model="form.brandId"
      :options="brandOptions"
      :label="t('dashboard.products.carBrand')"
      :placeholder="t('form.choose')"
      :disabled="lockedFromCatalog"
      :error="errors.brandId"
      surface
    />
    <TextField
      surface
      :model-value="form.price"
      :label="t('dashboard.products.priceBeforeTax')"
      inputmode="decimal"
      dir="ltr"
      class="rtl:text-right"
      :error="errors.price"
      @update:model-value="form.price = sanitizePrice($event)"
    />
    <TextField
      surface
      :model-value="form.quantity"
      :label="t('dashboard.products.quantity')"
      :placeholder="t('dashboard.products.quantityPlaceholder')"
      :hint="t('dashboard.products.quantityHint')"
      inputmode="numeric"
      dir="ltr"
      class="rtl:text-right"
      :error="errors.quantity"
      @update:model-value="form.quantity = sanitizeQuantity($event)"
    />
    <p
      v-if="reserved > 0"
      class="-mt-2 flex items-center gap-2 rounded-lg bg-surface p-2 text-body-sm text-secondary"
      role="status"
    >
      <ClockIcon class="size-4 shrink-0 text-orange" aria-hidden="true" />
      {{ t('dashboard.products.stockSummary', { available: form.quantity || 0, reserved }) }}
    </p>
    <BaseButton type="submit" class="w-[115px] self-start px-10" :loading="busy">{{
      submitLabel
    }}</BaseButton>
  </form>
</template>
