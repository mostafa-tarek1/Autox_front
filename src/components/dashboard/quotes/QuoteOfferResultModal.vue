<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import CheckIcon from '@/assets/icons/checkmark-circle-01--stroke-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'

/**
 * Confirmation after the supplier prices a request, declines it or answers an availability
 * request. The button goes back to the quotes by default; `to` sends it elsewhere, and `null`
 * only closes the dialog (a WhatsApp link's page has no dashboard session to go back to).
 */
withDefaults(defineProps<{ title: string; actionLabel?: string; to?: RouteLocationRaw | null }>(), {
  actionLabel: undefined,
  to: () => ({ name: 'dashboard-quotes' }),
})
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
</script>

<template>
  <BaseModal v-model:open="open" :dismissible="false" panel-class="max-w-[385px] px-6 py-10">
    <div class="flex flex-col items-center gap-6 text-center">
      <span class="grid size-14 place-items-center rounded-full bg-accent/20 text-primary">
        <CheckIcon class="size-8" aria-hidden="true" />
      </span>
      <p class="text-h4 text-ink">{{ title }}</p>
      <BaseButton v-if="to" block :to="to">
        {{ actionLabel ?? t('dashboard.quotes.offer.backToQuotes') }}
      </BaseButton>
      <BaseButton v-else block @click="open = false">
        {{ actionLabel ?? t('common.close') }}
      </BaseButton>
    </div>
  </BaseModal>
</template>
