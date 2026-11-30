<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import PartTags from '@/components/catalog/PartTags.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import QuantityStepper from '@/components/ui/QuantityStepper.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { cartAvailability } from '@/stores/cart'

import type { CartItem } from './types'

/**
 * Cart line (Figma "product card" 194:4196): part details, quantity and line total. Its stock chip
 * follows the quantity: "متوفر في المخزن" while the supplier's quantity covers it, otherwise
 * "يحتاج لتأكيد التوفر" (with what the supplier holds, when it gave a quantity).
 */
const props = defineProps<{ item: CartItem }>()
const emit = defineEmits<{ 'update:quantity': [value: number] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const quantity = computed({
  get: () => props.item.quantity,
  set: (value: number) => emit('update:quantity', value),
})
const availability = computed(() => cartAvailability(props.item))
const isShort = computed(
  () => availability.value === 'needsConfirmation' && props.item.stockQuantity !== null,
)
</script>

<template>
  <article
    class="flex flex-col gap-4 rounded-xl border border-line bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
  >
    <div class="flex min-w-0 flex-col items-start gap-2">
      <h3 class="text-body-md text-ink">{{ localized(item.title) }}</h3>
      <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
      <PartTags :type="item.type" :country-id="item.countryId" />
      <p class="flex flex-wrap items-center gap-2">
        <span
          class="inline-flex h-6 items-center rounded-full px-2 py-1 text-sm leading-4"
          :class="
            availability === 'inStock' ? 'bg-success/10 text-success' : 'bg-orange/10 text-orange'
          "
        >
          {{ t(`shop.cart.${availability}`) }}
        </span>
        <span v-if="isShort" class="text-body-sm text-secondary">
          {{ t('shop.cart.stockShort', { count: item.stockQuantity }) }}
        </span>
      </p>
    </div>

    <div class="flex shrink-0 items-center justify-between gap-6 sm:justify-end">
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
        :min="1"
        :label="t('catalog.quantityFor', { part: item.partNumber })"
      />
    </div>
  </article>
</template>
