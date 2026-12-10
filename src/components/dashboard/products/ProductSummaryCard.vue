<script setup lang="ts">
import PartTags from '@/components/catalog/PartTags.vue'
import type { PartType } from '@/types/catalog'

/**
 * Bordered part card used in the alternatives drawer; the country is the name the API sends.
 * `action` sits at the inline end of the name (an alternative's remove button); the default slot
 * goes under the tags (an alternative's own price and quantity).
 */
defineProps<{ name: string; number: string; type: PartType | null; origin: string | null }>()
</script>

<template>
  <article class="flex flex-col items-start gap-2 rounded-xl border border-line p-3">
    <div class="flex w-full items-start justify-between gap-3">
      <h3 class="text-body-md text-ink">{{ name }}</h3>
      <slot name="action" />
    </div>
    <p class="text-body-md text-primary" dir="ltr">{{ number }}</p>
    <PartTags v-if="type" :type="type" :country-name="origin" />
    <slot />
  </article>
</template>
