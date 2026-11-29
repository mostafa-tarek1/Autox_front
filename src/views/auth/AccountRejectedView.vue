<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import FileUnknownIcon from '@/assets/icons/file-unknown--stroke-rounded.svg'
import UserBlockIcon from '@/assets/icons/user-block-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { rejectionReasons } from '@/mocks/auth'

/** Registration rejected by the admin, with the wrong data and a way back (Figma 1292:12207). */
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
          {{ t('auth.rejected.reasonsTitle') }}
        </p>
        <ul class="flex flex-col gap-1 text-body-md text-ink">
          <li v-for="reason in rejectionReasons" :key="localized(reason)">
            {{ localized(reason) }}
          </li>
        </ul>
      </div>
    </div>
    <BaseButton :to="{ name: 'register' }" class="w-full sm:w-[304px]">
      {{ t('auth.rejected.registerAgain') }}
    </BaseButton>
  </AuthCard>
</template>
