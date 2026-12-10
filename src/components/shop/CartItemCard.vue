<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import PartTags from '@/components/catalog/PartTags.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import QuantityStepper from '@/components/ui/QuantityStepper.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'

import type { CartAvailability, CartItem } from './types'

/**
 * Cart line (Figma "product card" 194:4196): part details, quantity and line total. Its stock chip
 * follows the quantity: "متوفر في المخزن" while the supplier's quantity covers it, otherwise
 * "يحتاج لتأكيد التوفر". The trader never sees how many the supplier holds (C-263). A line whose
 * offer was stopped or deleted reads "غير متاحة": the API sends no price for it, so the price and
 * quantity give way to a delete button, the only way past the blocked cart. On any other line the
 * minus stays active at 1 and takes the line out (quantity 0), as on the search cards.
 */
const props = defineProps<{ item: CartItem }>()
const emit = defineEmits<{ 'update:quantity': [value: number]; remove: [] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const quantity = computed({
  get: () => props.item.quantity,
  set: (value: number) => emit('update:quantity', value),
})
const availability = computed<CartAvailability>(() => {
  if (!props.item.available) {
    return 'unavailable'
  }
  return props.item.inStock ? 'inStock' : 'needsConfirmation'
})

const chipClasses: Record<CartAvailability, string> = {
  inStock: 'bg-success/10 text-success',
  needsConfirmation: 'bg-orange/10 text-orange',
  unavailable: 'bg-error/10 text-error',
}
</script>

<template>
  <article
    class="flex flex-col gap-4 rounded-xl border border-line bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
  >
    <div class="flex min-w-0 flex-col items-start gap-2">
      <h3 class="text-body-md text-ink">{{ localized(item.title) }}</h3>
      <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
      <PartTags :type="item.type" :country-id="item.countryId" :country-name="item.countryName" />
      <span
        class="inline-flex h-6 items-center rounded-full px-2 py-1 text-sm leading-4"
        :class="chipClasses[availability]"
      >
        {{ t(`shop.cart.${availability}`) }}
      </span>
    </div>

    <button
      v-if="availability === 'unavailable'"
      type="button"
      class="inline-flex h-[38px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-line bg-surface px-6 py-2 text-button text-error transition hover:border-error sm:self-center"
      :aria-label="t('shop.cart.removeLine', { part: item.partNumber })"
      @click="emit('remove')"
    >
      <DeleteIcon class="size-4" aria-hidden="true" />
      {{ t('shop.cart.remove') }}
    </button>
    <div v-else class="flex shrink-0 items-center justify-between gap-6 sm:justify-end">
      <PriceTag
        :amount="item.unitPrice * item.quantity"
        decimals
        :grouping="false"
        small-symbol
        class="text-body-sm text-ink"
      />
      <QuantityStepper
        v-model="quantity"
        variant="surface"
        size="sm"
        :label="t('catalog.quantityFor', { part: item.partNumber })"
      />
    </div>
  </article>
</template>
