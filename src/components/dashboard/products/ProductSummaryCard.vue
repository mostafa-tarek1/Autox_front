<script setup lang="ts">
import PartTags from '@/components/catalog/PartTags.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { SupplierProduct } from '@/mocks/dashboard-products'

/** Bordered part card used in the alternatives drawer. */
defineProps<{ product: SupplierProduct }>()
const localized = useLocalizedText()
</script>

<template>
  <article class="flex flex-col items-start gap-2 rounded-xl border border-line p-3">
    <h3 class="text-body-md text-ink">{{ localized(product.name) }}</h3>
    <p class="text-body-md text-primary" dir="ltr">{{ product.partNumber }}</p>
    <PartTags :type="product.type" :country-id="product.countryId" />
  </article>
</template>
