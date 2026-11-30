<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import PartTags from '@/components/catalog/PartTags.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { SupplierQuoteItem } from '@/mocks/dashboard-quotes'

/** Requested part inside the offer-details drawer (Figma "product card", 424×122). */
defineProps<{ item: SupplierQuoteItem }>()
const { t } = useI18n()
const localized = useLocalizedText()
</script>

<template>
  <article
    class="flex items-start justify-between gap-8 rounded-xl border border-line bg-white p-3"
  >
    <div class="flex min-w-0 flex-col items-start gap-2">
      <h4 class="text-body-md text-ink">{{ localized(item.title) }}</h4>
      <p dir="ltr" class="text-body-md text-primary">{{ item.partNumber }}</p>
      <PartTags :type="item.type" :country-id="item.countryId" />
    </div>
    <span class="shrink-0 text-body-sm text-secondary">
      {{ t('dashboard.quotes.details.pieces', { count: item.quantity }) }}
    </span>
  </article>
</template>
