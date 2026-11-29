<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import UserBlockIcon from '@/assets/icons/user-block-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import SupportContacts from '@/components/auth/SupportContacts.vue'

/** Suspended trader account: contact details to ask why or to reactivate (Figma 1292:12466). */
const { t } = useI18n()
</script>

<template>
  <AuthCard aria-labelledby="suspended-title" role="status">
    <span class="grid size-16 place-items-center rounded-full bg-white text-error">
      <UserBlockIcon class="size-8" aria-hidden="true" />
    </span>
    <AuthHeading
      title-id="suspended-title"
      :title="t('auth.suspended.title')"
      :subtitle="t('auth.suspended.subtitle')"
      class="gap-4!"
    />
    <SupportContacts />
  </AuthCard>
</template>
