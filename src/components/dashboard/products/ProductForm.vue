<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText, type LocalizedText } from '@/composables/useLocalizedText'
import { originCountries } from '@/mocks/catalog'
import { productBrands } from '@/mocks/dashboard-products'
import {
  findCatalogPart,
  priceInput,
  type CatalogPart,
  type SupplierProduct,
} from '@/services/api/supplier/products'
import { PART_TYPES, type PartType } from '@/types/catalog'

import type { ProductDraft } from './supplierProducts'

/**
 * Manual add / edit form (884:15299, edit 1262:14485): part number, name, type, country of origin,
 * car brand, the price before VAT and the optional available quantity.
 * - A part number the catalog already has (`GET supplier/catalog/parts`, matched once typing
 *   stops) brings its type, country and brand, read-only; the offer is then added on that part.
 * - Editing (`edit`) changes the offer only: the price and the quantity.
 * - While direct purchases hold some of it (`reserved`), the quantity field is what is left to sell
 *   and a line under it reads «متاح N + محجوز M بانتظار الدفع» (C-266). Only the supplier sees
 *   quantities; traders only see whether a part is in stock (C-263).
 *
 * The API takes the brand and the country as names and has no list of them for suppliers: the
 * choices are the app's own, and a name the catalog sends that is not among them is added as is.
 */
type Field = 'partNumber' | 'name' | 'type' | 'countryId' | 'brandId' | 'price' | 'quantity'

const props = withDefaults(
  defineProps<{
    initial?: SupplierProduct | null
    submitLabel: string
    edit?: boolean
    reserved?: number
    busy?: boolean
    /** The API's refusals (422), by field. */
    serverErrors?: Partial<Record<Field, string>>
  }>(),
  { initial: null, reserved: 0, busy: false, serverErrors: () => ({}) },
)
const emit = defineEmits<{ submit: [draft: ProductDraft] }>()
const { t } = useI18n()
const localized = useLocalizedText()
const LOOKUP_DELAY = 400
/** Prefix of a select value that is a name sent by the API rather than one of the app's choices. */
const API_NAME = 'name:'

interface NamedChoice {
  id: string
  name: LocalizedText
}

/** The choice whose name (in any language) is `name`, or the name itself as an extra choice. */
function choiceFor(choices: NamedChoice[], name: string | null | undefined): string | null {
  const wanted = name?.trim().toLowerCase()
  if (!wanted) {
    return null
  }
  const found = choices.find(({ name: text }) =>
    (typeof text === 'string' ? [text] : Object.values(text)).some(
      (value) => value?.trim().toLowerCase() === wanted,
    ),
  )
  return found ? found.id : `${API_NAME}${name!.trim()}`
}

/** The name sent for a choice: its English name (matched without case), else the Arabic one. */
function nameOf(choices: NamedChoice[], value: string): string {
  if (value.startsWith(API_NAME)) {
    return value.slice(API_NAME.length)
  }
  const text = choices.find((choice) => choice.id === value)?.name
  if (!text) {
    return value
  }
  return typeof text === 'string' ? text : (text.en ?? text.ar)
}

/** The page keys the form by the offer, so the initial values are read once. */
const form = reactive({
  partNumber: props.initial?.partNumber ?? '',
  name: props.initial?.name ?? '',
  type: (props.initial ? props.initial.type : 'original') as PartType | null,
  countryId: (props.initial ? choiceFor(originCountries, props.initial.origin) : 'taiwan') as
    string | null,
  brandId: (props.initial ? choiceFor(productBrands, props.initial.brand) : 'toyota') as
    string | null,
  price: props.initial ? props.initial.priceText : '0',
  quantity: props.initial?.quantity != null ? String(props.initial.quantity) : '',
})
const submitted = ref(false)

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

/** Type, country and brand come from the catalog for a known part, and never change on edit. */
const lockedFromCatalog = computed(() => props.edit || Boolean(catalogPart.value))

watch(catalogPart, (part) => {
  if (part) {
    form.type = part.type ?? form.type
    form.countryId = choiceFor(originCountries, part.origin) ?? form.countryId
    form.brandId = choiceFor(productBrands, part.brand) ?? form.brandId
  }
})

function withApiName(choices: Array<{ value: string; label: string }>, value: string | null) {
  return value?.startsWith(API_NAME)
    ? [...choices, { value, label: value.slice(API_NAME.length) }]
    : choices
}

const typeOptions = computed(() =>
  PART_TYPES.map((type) => ({ value: type, label: t(`catalog.partTypes.${type}`) })),
)
const countryOptions = computed(() =>
  withApiName(
    originCountries.map((country) => ({ value: country.id, label: localized(country.name) })),
    form.countryId,
  ),
)
const brandOptions = computed(() =>
  withApiName(
    productBrands.map((brand) => ({ value: brand.id, label: localized(brand.name) })),
    form.brandId,
  ),
)

const localErrors = computed<Partial<Record<Field, string>>>(() => {
  if (!submitted.value) {
    return {}
  }
  const quantity = Number(form.quantity)
  const local = {
    partNumber: form.partNumber.trim() ? '' : t('dashboard.products.errors.partNumber'),
    name: form.name.trim() ? '' : t('dashboard.products.errors.name'),
    type: form.type ? '' : t('dashboard.products.errors.type'),
    countryId: form.countryId ? '' : t('dashboard.products.errors.country'),
    brandId: form.brandId ? '' : t('dashboard.products.errors.brand'),
    price: priceInput(form.price) ? '' : t('dashboard.products.errors.price'),
    quantity:
      !form.quantity || (Number.isInteger(quantity) && quantity >= 0)
        ? ''
        : t('dashboard.products.errors.quantity'),
  }
  return Object.fromEntries(Object.entries(local).filter(([, message]) => message))
})
const errors = computed(() => ({ ...props.serverErrors, ...localErrors.value }))

function submit(): void {
  submitted.value = true
  if (Object.keys(localErrors.value).length || props.busy) {
    return
  }
  emit('submit', {
    partNumber: form.partNumber.trim(),
    name: form.name.trim(),
    type: form.type!,
    origin: nameOf(originCountries, form.countryId!),
    brand: nameOf(productBrands, form.brandId!),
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
      :disabled="edit"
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
