<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { watch } from 'vue'

import SearchListIcon from '@/assets/icons/search-list-02--solid-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import BaseModal from '@/components/ui/BaseModal.vue'

/**
 * "تم الاضافة بنجاح" (976:9918): 320px surface card, closes itself after a moment.
 * `review`: a part that is not in the catalog yet waits for the admin (Figma 1292:13033), with an
 * orange icon and a second line.
 */
const props = withDefaults(
  defineProps<{
    message: string
    description?: string
    tone?: 'success' | 'review'
    duration?: number
  }>(),
  { description: undefined, tone: 'success', duration: 1600 },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ closed: [] }>()

const { start, stop } = useTimeoutFn(
  () => (open.value = false),
  () => props.duration,
  { immediate: false },
)

watch(open, (isOpen, wasOpen) => {
  if (isOpen) {
    start()
  } else {
    stop()
    if (wasOpen) {
      emit('closed')
    }
  }
})
</script>

<template>
  <BaseModal
    v-model:open="open"
    tone="surface"
    :panel-class="`max-w-[320px] rounded-2xl px-6 ${tone === 'review' ? 'py-10' : 'py-12'}`"
    :dismissible="true"
    close-class="hidden"
  >
    <div
      v-if="tone === 'review'"
      class="flex flex-col items-center gap-4 text-center"
      role="status"
    >
      <span class="grid size-14 place-items-center rounded-full bg-orange/10 text-orange">
        <SearchListIcon class="size-6" aria-hidden="true" />
      </span>
      <div class="flex flex-col gap-2 text-secondary">
        <p class="text-h4">{{ message }}</p>
        <p v-if="description" class="text-body-sm">{{ description }}</p>
      </div>
    </div>
    <div v-else class="flex flex-col items-center gap-2 text-center" role="status">
      <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
        <TickIcon class="size-8" aria-hidden="true" />
      </span>
      <p class="text-h4 text-secondary">{{ message }}</p>
    </div>
  </BaseModal>
</template>
