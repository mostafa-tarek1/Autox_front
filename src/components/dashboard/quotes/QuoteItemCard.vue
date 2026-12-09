<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import PartTags from '@/components/catalog/PartTags.vue'

import type { SupplierQuoteItem } from './types'

/**
 * Requested part inside the offer-details drawer (Figma "product card", 424×122). The type and
 * origin tags are the catalog's (spec 025 §9); a part that is not in the catalog has none.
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
    <span class="shrink-0 text-body-sm text-secondary">
      {{ t('dashboard.quotes.details.pieces', { count: item.quantity }) }}
    </span>
  </article>
</template>
