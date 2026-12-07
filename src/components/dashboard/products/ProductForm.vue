<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ClockIcon from '@/assets/icons/clock-01--duotone-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { originCountries } from '@/mocks/catalog'
import { findCatalogEntry, productBrands } from '@/mocks/dashboard-products'
import { PART_TYPES, type PartType } from '@/types/catalog'

import type { ProductDraft } from './useSupplierProducts'

/**
 * Manual add / edit form (884:15299, edit 1262:14485): part number, name, type, country of origin,
 * car brand, the price before VAT and the optional available quantity.
 * - A part number the catalog already has brings its type, country and brand, read-only.
 * - Editing (`edit`) changes the offer only: the price and the quantity.
 * - While direct purchases hold some of it (`reserved`), the quantity field is what is left to sell
 *   and a line under it reads «متاح N + محجوز M بانتظار الدفع» (C-266). Only the supplier sees
 *   quantities; traders only see whether a part is in stock (C-263).
 */
const props = withDefaults(
  defineProps<{ initial?: ProductDraft; submitLabel: string; edit?: boolean; reserved?: number }>(),
  { initial: undefined, reserved: 0 },
)
const emit = defineEmits<{ submit: [draft: ProductDraft] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const form = reactive({
  partNumber: props.initial?.partNumber ?? '',
  name: props.initial ? localized(props.initial.name) : '',
  type: (props.initial?.type ?? 'original') as PartType | null,
  countryId: (props.initial?.countryId ?? 'taiwan') as string | null,
  brandId: (props.initial?.brandId ?? 'toyota') as string | null,
  price: props.initial ? String(props.initial.price) : '0',
  quantity: props.initial?.quantity != null ? String(props.initial.quantity) : '',
})
const submitted = ref(false)

const catalogEntry = computed(() => (props.edit ? undefined : findCatalogEntry(form.partNumber)))
/** Type, country and brand come from the catalog for a known part, and never change on edit. */
const lockedFromCatalog = computed(() => props.edit || Boolean(catalogEntry.value))

watch(catalogEntry, (entry) => {
  if (entry) {
    form.type = entry.type
    form.countryId = entry.countryId
    form.brandId = entry.brandId
  }
})

const typeOptions = computed(() =>
  PART_TYPES.map((type) => ({ value: type, label: t(`catalog.partTypes.${type}`) })),
)
const countryOptions = computed(() =>
  originCountries.map((country) => ({ value: country.id, label: localized(country.name) })),
)
const brandOptions = computed(() =>
  productBrands.map((brand) => ({ value: brand.id, label: localized(brand.name) })),
)

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  const price = Number(form.price)
  const quantity = Number(form.quantity)
  return {
    partNumber: form.partNumber.trim() ? '' : t('dashboard.products.errors.partNumber'),
    name: form.name.trim() ? '' : t('dashboard.products.errors.name'),
    type: form.type ? '' : t('dashboard.products.errors.type'),
    countryId: form.countryId ? '' : t('dashboard.products.errors.country'),
    brandId: form.brandId ? '' : t('dashboard.products.errors.brand'),
    price: Number.isFinite(price) && price > 0 ? '' : t('dashboard.products.errors.price'),
    quantity:
      !form.quantity || (Number.isInteger(quantity) && quantity >= 0)
        ? ''
        : t('dashboard.products.errors.quantity'),
  }
})

function submit(): void {
  submitted.value = true
  if (Object.values(errors.value).some(Boolean)) {
    return
  }
  emit('submit', {
    partNumber: form.partNumber.trim(),
    name: form.name.trim(),
    type: form.type!,
    countryId: form.countryId!,
    brandId: form.brandId!,
    price: Number(form.price),
    quantity: form.quantity ? Number(form.quantity) : null,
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
    <BaseButton type="submit" class="w-[115px] self-start px-10">{{ submitLabel }}</BaseButton>
  </form>
</template>
