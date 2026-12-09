<script setup lang="ts">
import PartTags from '@/components/catalog/PartTags.vue'
import type { PartType } from '@/types/catalog'

/** Bordered part card used in the alternatives drawer; the country is the name the API sends. */
defineProps<{ name: string; number: string; type: PartType | null; origin: string | null }>()
</script>

<template>
  <article class="flex flex-col items-start gap-2 rounded-xl border border-line p-3">
    <h3 class="text-body-md text-ink">{{ name }}</h3>
    <p class="text-body-md text-primary" dir="ltr">{{ number }}</p>
    <PartTags v-if="type" :type="type" :country-name="origin" />
  </article>
</template>
