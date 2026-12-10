<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'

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
  <ConfirmDialog
    v-model:open="open"
    :title="t('orders.cancelSeller.title', { seller })"
    :hint="t('orders.cancelSeller.hint')"
    :confirm-label="t('orders.cancelSeller.yes')"
    :cancel-label="t('orders.cancelSeller.no')"
    :loading="loading"
    :error="error"
    @confirm="emit('confirm')"
  />
</template>
