<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FileUnknownIcon from '@/assets/icons/file-unknown--stroke-rounded.svg'
import UserBlockIcon from '@/assets/icons/user-block-01--duotone-rounded.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import SupportContacts from '@/components/auth/SupportContacts.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { accountStatusRoute } from '@/router/authGuard'
import { readStoredToken, useAuthStore } from '@/stores/auth'

/**
 * Registration rejected by the admin (Figma 1292:12207): the admin's reason and the support
 * contacts. A rejected trader cannot register again; the administration sorts it out. Once the
 * admin opens it (the API's `can_resubmit`, spec 022) the screen offers one resubmission.
 */
const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const errorMessage = useApiErrorMessage()

const reason = ref('')
const isResubmissionOpen = ref(false)
const loadError = ref('')

/**
 * The signed-in trader's account (`GET traders/me`): the admin's reason and `can_resubmit`. Read
 * once mounted, since the pre-rendered page has no session; without one it goes to sign-in, and
 * an account that is no longer rejected (resubmitted, approved) gets its own screen.
 */
onMounted(async () => {
  if (!readStoredToken()) {
    await router.replace({ name: 'login' })
    return
  }
  try {
    const account = await auth.loadAccount()
    if (account.status !== 'rejected') {
      await router.replace(accountStatusRoute(account.status) ?? { name: 'home' })
      return
    }
    reason.value = account.status_reason ?? ''
    isResubmissionOpen.value = account.can_resubmit
  } catch (error) {
    loadError.value = errorMessage(error)
  }
})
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
        <p v-if="loadError" class="text-body-md text-error" role="alert">{{ loadError }}</p>
        <p v-else class="text-body-md whitespace-pre-line text-ink">{{ reason }}</p>
      </div>
      <div
        v-if="isResubmissionOpen"
        class="flex flex-col items-stretch gap-3 rounded-2xl bg-white p-4"
        role="status"
      >
        <p class="text-body-md text-ink">{{ t('auth.resubmit.opened') }}</p>
        <BaseButton block :to="{ name: 'account-resubmit' }">
          {{ t('auth.resubmit.title') }}
        </BaseButton>
      </div>
    </div>
    <SupportContacts />
  </AuthCard>
</template>
