<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import { useProtectedImage } from '@/composables/useProtectedFile'

/**
 * A photo of a return request. The API serves it to its owner only, so it is downloaded with the
 * token, once its tile comes near the screen; a grey tile stands in meanwhile. A PDF shows its
 * name instead.
 */
const props = defineProps<{ url: string; name: string; mime: string; alt: string }>()
const { t } = useI18n()
const isImage = computed(() => props.mime.startsWith('image/'))
const placeholder = useTemplateRef<HTMLElement>('placeholder')
const { src, failed } = useProtectedImage(() => (isImage.value ? props.url : null), {
  lazy: placeholder,
})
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
    v-else-if="isImage && failed"
    class="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-body-sm text-secondary"
  >
    <AlertIcon class="size-6" aria-hidden="true" />
    {{ t('returns.photoFailed') }}
  </span>
  <span
    v-else-if="isImage"
    ref="placeholder"
    role="img"
    :aria-label="alt"
    aria-busy="true"
    class="block size-full bg-line/60 motion-safe:animate-pulse"
  />
  <span
    v-else
    class="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-body-sm text-secondary"
  >
    <FileIcon class="size-6 text-primary" aria-hidden="true" />
    <span class="w-full truncate">{{ name }}</span>
  </span>
</template>
