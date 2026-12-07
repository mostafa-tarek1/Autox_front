<script setup lang="ts">
import { computed } from 'vue'

import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import { useProtectedImage } from '@/composables/useProtectedFile'

/**
 * A photo of a return request. The API serves it to its owner only, so it is downloaded with the
 * token first; a PDF shows its name instead.
 */
const props = defineProps<{ url: string; name: string; mime: string; alt: string }>()
const isImage = computed(() => props.mime.startsWith('image/'))
const { src } = useProtectedImage(() => (isImage.value ? props.url : null))
</script>

<template>
  <img
    v-if="isImage && src"
    :src="src"
    :alt="alt"
    width="156"
    height="126"
    class="size-full scale-110 object-cover"
  />
  <span
    v-else
    class="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-body-sm text-secondary"
  >
    <FileIcon v-if="!isImage" class="size-6 text-primary" aria-hidden="true" />
    <span class="w-full truncate">{{ name }}</span>
  </span>
</template>
