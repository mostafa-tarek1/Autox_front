<script setup lang="ts">
import { useId } from 'vue'

import AlertIcon from '@/assets/icons/alert-02--stroke-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'

/**
 * The question asked before an action that cannot be undone (the orders' «حذف طلب الشركة؟»
 * look): the alert, the question, a hint, then «نعم» and «لا». It cannot be dismissed while the
 * action runs and shows the action's error; the caller closes it once the action went through.
 */
defineProps<{
  title: string
  hint: string
  confirmLabel: string
  cancelLabel: string
  loading?: boolean
  error?: string
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ confirm: [] }>()
const titleId = useId()
</script>

<template>
  <BaseModal
    v-model:open="open"
    tone="surface"
    panel-class="max-w-[385px] rounded-2xl px-6 py-12"
    close-class="top-2 start-2"
    :dismissible="!loading"
    :labelled-by="titleId"
  >
    <div class="flex flex-col items-center gap-8">
      <div class="flex flex-col items-center gap-4 text-center">
        <span class="grid size-14 place-items-center rounded-full bg-error/10 text-error">
          <AlertIcon class="size-8" aria-hidden="true" />
        </span>
        <h2 :id="titleId" class="text-h4 text-secondary">{{ title }}</h2>
        <p class="text-body-sm text-secondary">{{ hint }}</p>
        <p v-if="error" class="text-body-sm text-error" role="alert">{{ error }}</p>
      </div>
      <div class="grid w-full grid-cols-2 gap-6">
        <BaseButton block :loading="loading" @click="emit('confirm')">
          {{ confirmLabel }}
        </BaseButton>
        <BaseButton variant="soft" block :disabled="loading" @click="open = false">
          {{ cancelLabel }}
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
