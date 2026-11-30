<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import HotPriceIcon from '@/assets/icons/hot-price--solid-rounded.svg'
import PartTags from '@/components/catalog/PartTags.vue'
import BaseChip from '@/components/ui/BaseChip.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import QuantityStepper from '@/components/ui/QuantityStepper.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { Product } from '@/types/catalog'

/**
 * Grid card on the offers page (Figma "product card" 1167:9460): part details on top, then the
 * discounted price with the old one struck through and the quantity on a grey bar. Hover lifts it
 * with the soft shadow (variant 2).
 */
defineProps<{ product: Product }>()
const quantity = defineModel<number>('quantity', { default: 0 })
const { t } = useI18n()
const localized = useLocalizedText()
</script>

<template>
  <article
    class="flex h-full flex-col justify-between gap-6 rounded-2xl bg-white p-4 transition-shadow hover:shadow-soft"
  >
    <div class="flex flex-col items-start gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="grid size-6 shrink-0 place-items-center rounded bg-white">
          <img
            :src="product.brandLogo"
            alt=""
            width="24"
            height="24"
            class="h-[19px] w-5 object-contain"
          />
        </span>
        <h3 class="text-body-md text-ink">{{ localized(product.title) }}</h3>
        <BaseChip v-if="product.highlight === 'cheapest'" tone="success" class="h-6! px-2! py-1!">
          <template #icon><HotPriceIcon class="size-3.5" aria-hidden="true" /></template>
          {{ t('catalog.badges.cheapest') }}
        </BaseChip>
      </div>
      <p dir="ltr" class="text-h4 text-primary">{{ product.partNumber }}</p>
      <p class="text-body-md text-muted">
        {{ t('catalog.supplierLabel', { position: product.supplierPosition }) }}
      </p>
      <PartTags :type="product.type" :country-id="product.countryId" />
    </div>

    <div class="flex items-center justify-between gap-6 rounded-xl bg-surface p-2">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <PriceTag
          :amount="product.price"
          decimals
          size="md"
          tone="primary"
          class="whitespace-nowrap"
        />
        <template v-if="product.priceBefore">
          <span class="sr-only">{{ t('offers.priceBefore') }}</span>
          <del class="text-body-sm whitespace-nowrap text-muted">
            <PriceTag :amount="product.priceBefore" decimals small-symbol />
          </del>
        </template>
      </p>
      <QuantityStepper
        v-model="quantity"
        variant="white"
        :label="t('catalog.quantityFor', { part: product.partNumber })"
      />
    </div>
  </article>
</template>
