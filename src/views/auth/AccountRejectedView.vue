<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import FileUnknownIcon from '@/assets/icons/file-unknown--stroke-rounded.svg'
import UserBlockIcon from '@/assets/icons/user-block-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import SupportContacts from '@/components/auth/SupportContacts.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { rejectionReason } from '@/mocks/auth'

/**
 * Registration rejected by the admin (Figma 1292:12207): the admin's reason and the support
 * contacts. A rejected trader cannot register again; the administration sorts it out.
 */
const { t } = useI18n()
const localized = useLocalizedText()
</script>

<template>
  <AuthCard aria-labelledby="rejected-title" role="status">
    <span class="grid size-16 place-items-center rounded-full bg-white text-error">
      <UserBlockIcon class="size-8" aria-hidden="true" />
    </span>
    <div class="flex w-full max-w-[376px] flex-col gap-3">
      <AuthHeading
        title-id="rejected-title"
        :title="t('auth.rejected.title')"
        :subtitle="t('auth.rejected.subtitle')"
      />
      <div class="flex flex-col items-start gap-2 rounded-2xl bg-white p-4">
        <p class="flex items-center gap-2 text-body-md text-secondary">
          <FileUnknownIcon class="size-4 shrink-0 text-error" aria-hidden="true" />
          {{ t('auth.rejected.reasonTitle') }}
        </p>
        <p class="text-body-md whitespace-pre-line text-ink">{{ localized(rejectionReason) }}</p>
      </div>
    </div>
    <SupportContacts />
  </AuthCard>
</template>
