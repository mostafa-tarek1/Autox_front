<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import PartTags from '@/components/catalog/PartTags.vue'
import BaseChip from '@/components/ui/BaseChip.vue'
import PriceTag from '@/components/ui/PriceTag.vue'

import type { SupplierOrderItem } from './supplierOrders'

/**
 * A part of a supplier's order, in the order drawer (Figma 780:945) and on the availability link
 * page: its name and number, then its type, origin and brand as far as the part is classified
 * (spec 025 أساسيات); the pieces and the line at the supplier's price before VAT. The `status` slot
 * goes under the part's tags (the item's state, so the tags keep their row); the default slot goes
 * before the pieces (its «متوفر» switch). Stacked on phones.
 */
defineProps<{ item: SupplierOrderItem }>()
const { t } = useI18n()
</script>

<template>
  <li
    class="flex flex-col gap-3 rounded-xl border border-line p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8"
  >
    <div class="flex min-w-0 flex-col items-start gap-2">
      <p class="text-body-md text-ink">{{ item.name }}</p>
      <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
      <span v-if="item.type || item.origin || item.brand" class="flex flex-wrap items-center gap-2">
        <PartTags v-if="item.type" :type="item.type" :country-name="item.origin" />
        <BaseChip v-else-if="item.origin">
          <span class="sr-only">{{ t('catalog.countryOfOrigin') }}:</span>
          {{ item.origin }}
        </BaseChip>
        <BaseChip v-if="item.brand">
          <template v-if="item.brandLogo" #icon>
            <img
              :src="item.brandLogo"
              alt=""
              width="24"
              height="16"
              class="h-4 w-6 object-contain"
            />
          </template>
          <span class="sr-only">{{ t('dashboard.home.details.brand') }}:</span>
          {{ item.brand }}
        </BaseChip>
      </span>
      <slot name="status" />
    </div>
    <div class="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 text-body-sm">
      <slot />
      <span class="text-secondary">{{
        t('dashboard.home.details.pieces', { count: item.quantity })
      }}</span>
      <PriceTag
        :amount="item.price"
        decimals
        :grouping="false"
        small-symbol
        class="text-body-sm text-ink"
      />
    </div>
  </li>
</template>
