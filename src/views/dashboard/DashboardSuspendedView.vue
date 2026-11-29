<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import UserRemoveIcon from '@/assets/icons/user-remove-01--duotone-rounded.svg'
import SupportContacts from '@/components/auth/SupportContacts.vue'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'

/** Suspended supplier account (Figma "الحساب موقوف" 1292:12640): contact details to reactivate. */
const { t } = useI18n()
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader />
    <main id="main" class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-48">
      <section
        class="flex h-fit w-full max-w-[539px] flex-col items-center gap-6 rounded-2xl bg-white p-6 text-center shadow-card sm:p-10"
        role="status"
        aria-labelledby="supplier-suspended-title"
      >
        <span class="grid size-[68px] place-items-center rounded-full bg-error/10 text-error">
          <UserRemoveIcon class="size-8" aria-hidden="true" />
        </span>
        <h1 id="supplier-suspended-title" class="text-h4 text-ink">
          {{ t('dashboard.suspended.title') }}
        </h1>
        <SupportContacts tone="light" />
      </section>
    </main>
    <DashboardFooter />
  </div>
</template>
