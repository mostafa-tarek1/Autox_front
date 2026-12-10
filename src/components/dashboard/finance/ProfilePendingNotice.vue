<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BaseButton from '@/components/ui/BaseButton.vue'
import { useDateTime } from '@/composables/useDateTime'

/**
 * A change waiting for the admin (025 §18), as the trader's company card shows one: what waits,
 * when it was sent, and «سحب الطلب». The old details stay in force until it is approved.
 */
defineProps<{ text: string; createdAt: string; loading?: boolean }>()
const emit = defineEmits<{ cancel: [] }>()
const { t } = useI18n()
const { formatDateTime } = useDateTime()
</script>

<template>
  <div
    class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-orange/10 p-3"
    role="status"
  >
    <span class="flex flex-col gap-1">
      <span class="text-body-sm text-orange">{{ text }}</span>
      <span class="text-caption text-secondary">
        {{ t('account.company.requestedAt', { date: formatDateTime(createdAt) }) }}
      </span>
    </span>
    <BaseButton variant="soft" size="sm" :loading="loading" @click="emit('cancel')">
      {{ t('account.company.withdrawChange') }}
    </BaseButton>
  </div>
</template>
