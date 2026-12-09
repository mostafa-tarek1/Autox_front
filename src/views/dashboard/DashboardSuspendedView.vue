<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FileUnknownIcon from '@/assets/icons/file-unknown--stroke-rounded.svg'
import UserRemoveIcon from '@/assets/icons/user-remove-01--duotone-rounded.svg'
import SupportContacts from '@/components/auth/SupportContacts.vue'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'

/**
 * Suspended supplier account (Figma "الحساب موقوف" 1292:12640): contact details to reactivate.
 * Reached from a `403 {status: "suspended", status_reason}` on sign-in or on any supplier call
 * (`supplier.active`), which ends the session. The admin's reason comes through history state (so
 * it survives a reload, and never lands in the URL), read once mounted since the page is
 * pre-rendered; without one the screen is as designed.
 */
const { t } = useI18n()
const router = useRouter()

const reason = ref('')

onMounted(() => {
  const state = router.options.history.state as { reason?: unknown }
  reason.value = typeof state.reason === 'string' ? state.reason.trim() : ''
})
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
        <div
          v-if="reason"
          class="flex w-full flex-col items-start gap-2 rounded-2xl bg-surface p-4 text-start"
        >
          <p class="flex items-center gap-2 text-body-md text-secondary">
            <FileUnknownIcon class="size-4 shrink-0 text-error" aria-hidden="true" />
            {{ t('dashboard.suspended.reasonTitle') }}
          </p>
          <p class="text-body-md whitespace-pre-line text-ink">{{ reason }}</p>
        </div>
        <SupportContacts tone="light" />
      </section>
    </main>
    <DashboardFooter />
  </div>
</template>
