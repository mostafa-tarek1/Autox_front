<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import UserCheckIcon from '@/assets/icons/user-check-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import { accountStatusRoute } from '@/router/authGuard'
import type { TraderAccountStatus } from '@/services/api/client'
import { readStoredToken, useAuthStore } from '@/stores/auth'

/**
 * Registration under review. The admin approves it from the dashboard, so the screen asks
 * for the account's status (`GET traders/me`, open to a trader under review) when it opens, every
 * {@link CHECK_INTERVAL_MS} while it is in view, and when the trader comes back to the tab: once
 * approved the trader goes to the platform, once rejected or suspended to that screen. Without a
 * session (opened directly) it only shows the message.
 */
const CHECK_INTERVAL_MS = 30_000

/** The statuses this screen stands for (`accountStatusRoute`). */
const PENDING: readonly TraderAccountStatus[] = ['unverified', 'under_review']

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

let timer: ReturnType<typeof setInterval> | undefined
let checking = false
let left = false

async function checkStatus(): Promise<void> {
  if (checking || left || !readStoredToken()) {
    return
  }
  checking = true
  try {
    const { status } = await auth.loadAccount()
    if (left || PENDING.includes(status)) {
      return
    }
    left = true
    await router.replace(accountStatusRoute(status) ?? { name: 'home' })
  } catch {
    // Offline or the session ended: the next check tries again; a 401 already signs out.
  } finally {
    checking = false
  }
}

function onVisible(): void {
  if (document.visibilityState === 'visible') {
    void checkStatus()
  }
}

onMounted(() => {
  if (!readStoredToken()) {
    return
  }
  void checkStatus()
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkStatus()
    }
  }, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', onVisible)
})

onBeforeUnmount(() => {
  left = true
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <AuthCard aria-labelledby="pending-title" role="status">
    <span class="grid size-16 place-items-center rounded-full bg-white text-primary">
      <UserCheckIcon class="size-8" aria-hidden="true" />
    </span>
    <AuthHeading
      title-id="pending-title"
      :title="t('auth.pending.title')"
      :subtitle="t('auth.pending.subtitle')"
    />
  </AuthCard>
</template>
