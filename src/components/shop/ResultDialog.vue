<script setup lang="ts">
import BaseModal from '@/components/ui/BaseModal.vue'
import { useId } from 'vue'

import AlertIcon from '@/assets/icons/alert-circle--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'

import type { RouteLocationRaw } from 'vue-router'

/**
 * Small result dialog with one action.
 * - `success`: lime tick ("تم ارسال الطلب ...").
 * - `warning`: orange alert, wider panel (Figma 386:8122, "يرجي العلم ان هناك بعض المنتجات ...").
 */
withDefaults(
  defineProps<{
    message: string
    actionLabel: string
    actionTo?: RouteLocationRaw
    tone?: 'success' | 'warning'
    /** Second line under a dark title ("سيتم مراجعتها من خلال الإدارة", Figma 1262:14441). */
    description?: string
  }>(),
  { actionTo: undefined, tone: 'success', description: undefined },
)
const emit = defineEmits<{ action: [] }>()
const open = defineModel<boolean>('open', { default: false })
const messageId = useId()
</script>

<template>
  <BaseModal
    :panel-class="`${tone === 'warning' ? 'max-w-[406px]' : 'max-w-[385px]'} rounded-2xl px-6 py-12`"
    v-model:open="open"
    tone="surface"
    :labelled-by="messageId"
    close-class="top-2 start-2"
  >
    <div class="flex flex-col items-center gap-6">
      <div class="flex flex-col items-center gap-4">
        <span
          v-if="tone === 'warning'"
          class="grid size-14 place-items-center rounded-full bg-orange/10 text-orange"
        >
          <AlertIcon class="size-8" aria-hidden="true" />
        </span>
        <span v-else class="grid size-10 place-items-center rounded-full bg-accent text-primary">
          <TickIcon class="size-8" aria-hidden="true" />
        </span>
        <div v-if="description" class="flex flex-col items-center gap-1 text-center">
          <p :id="messageId" class="text-h4 text-ink">{{ message }}</p>
          <p class="text-body-sm text-secondary">{{ description }}</p>
        </div>
        <p v-else :id="messageId" class="text-center text-h4 text-secondary">{{ message }}</p>
      </div>
      <BaseButton block :to="actionTo" @click="emit('action')">{{ actionLabel }}</BaseButton>
    </div>
  </BaseModal>
</template>
