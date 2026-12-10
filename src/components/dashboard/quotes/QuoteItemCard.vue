<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import PartTags from '@/components/catalog/PartTags.vue'
import PriceTag from '@/components/ui/PriceTag.vue'

import type { SupplierQuoteItem } from './types'

/**
 * Requested part inside the offer-details drawer (Figma "product card", 424×122). The type and
 * origin tags are the catalog's (spec 025 §9); a part that is not in the catalog has none. While
 * the supplier's offer stands, its price of one piece (before VAT) shows under the quantity.
 */
defineProps<{ item: SupplierQuoteItem }>()
const { t } = useI18n()
</script>

<template>
  <article
    class="flex items-start justify-between gap-8 rounded-xl border border-line bg-white p-3"
  >
    <div class="flex min-w-0 flex-col items-start gap-2">
      <h4 class="text-body-md text-ink">{{ item.name }}</h4>
      <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
      <PartTags v-if="item.type" :type="item.type" :country-name="item.origin" />
    </div>
    <div class="flex shrink-0 flex-col items-end gap-2">
      <span class="text-body-sm text-secondary">
        {{ t('dashboard.quotes.details.pieces', { count: item.quantity }) }}
      </span>
      <p v-if="item.unitPrice !== null" class="flex items-center gap-1 text-body-sm">
        <span class="text-secondary">{{ t('dashboard.quotes.details.unitPrice') }}</span>
        <PriceTag :amount="item.unitPrice" :grouping="false" decimals tone="primary" />
      </p>
    </div>
  </article>
</template>
