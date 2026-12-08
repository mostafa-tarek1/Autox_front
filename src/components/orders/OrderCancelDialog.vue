<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-02--stroke-standard.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'

/**
 * «حذف طلب الشركة رقم N؟»: the seller's unpaid items are cancelled and the seller is told; it
 * cannot be undone. Asked before the design's bin sends anything, as quotes do.
 */
defineProps<{ seller: string; loading?: boolean; error?: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ confirm: [] }>()
const { t } = useI18n()
</script>

<template>
  <BaseModal
    v-model:open="open"
    tone="surface"
    panel-class="max-w-[385px] rounded-2xl px-6 py-12"
    close-class="top-2 start-2"
    :dismissible="!loading"
    labelled-by="order-cancel-title"
  >
    <div class="flex flex-col items-center gap-8">
      <div class="flex flex-col items-center gap-4 text-center">
        <span class="grid size-14 place-items-center rounded-full bg-error/10 text-error">
          <AlertIcon class="size-8" aria-hidden="true" />
        </span>
        <h2 id="order-cancel-title" class="text-h4 text-secondary">
          {{ t('orders.cancelSeller.title', { seller }) }}
        </h2>
        <p class="text-body-sm text-secondary">{{ t('orders.cancelSeller.hint') }}</p>
        <p v-if="error" class="text-body-sm text-error" role="alert">{{ error }}</p>
      </div>
      <div class="grid w-full grid-cols-2 gap-6">
        <BaseButton block :loading="loading" @click="emit('confirm')">
          {{ t('orders.cancelSeller.yes') }}
        </BaseButton>
        <BaseButton variant="soft" block :disabled="loading" @click="open = false">
          {{ t('orders.cancelSeller.no') }}
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
