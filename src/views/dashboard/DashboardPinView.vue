<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import OtpInput from '@/components/auth/OtpInput.vue'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { MOCK_INVALID_PIN } from '@/mocks/dashboard'

const PIN_LENGTH = 4

/**
 * "يرجي ادخال كود PIN للدخول" (Figma "PIN" 1195:16117): where a WhatsApp link (an RFQ to price or an
 * availability request to answer) lands. The supplier's fixed 4-digit PIN replaces the one-time SMS
 * code here, then the linked request opens (`?redirect=/dashboard/...`). Signing in to the dashboard
 * itself stays phone + OTP. Mock check until the API is wired.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

/** Only a dashboard path is followed, never another site (`//host`) or page. */
const target = computed(() => {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && /^\/dashboard(\/|$)/.test(redirect) ? redirect : null
})
const titleId = useId()
const errorId = useId()

const pin = ref('')
const error = ref('')
const isSubmitting = ref(false)
const isComplete = computed(() => pin.value.length === PIN_LENGTH)

async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    await new Promise((resolve) => setTimeout(resolve, 400))
    if (pin.value === MOCK_INVALID_PIN) {
      error.value = t('dashboard.pin.wrong')
      return
    }
    await router.replace(target.value ?? { name: 'dashboard' })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader />
    <main id="main" class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-[157px]">
      <form
        class="flex h-fit w-full max-w-[582px] flex-col items-center gap-12 rounded-3xl bg-white px-5 py-14 shadow-soft sm:px-10"
        :aria-labelledby="titleId"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col items-center gap-2 text-center">
          <h1 :id="titleId" class="text-h2 text-ink">
            {{ t('dashboard.pin.enterTitle') }}
          </h1>
          <p class="text-body-md text-secondary">{{ t('dashboard.pin.linkHint') }}</p>
        </div>
        <div class="flex w-full flex-col items-center gap-8">
          <div class="flex flex-col items-center gap-2">
            <OtpInput
              v-model="pin"
              :length="PIN_LENGTH"
              tone="light"
              :invalid="Boolean(error)"
              :described-by="error ? errorId : undefined"
              @update:model-value="error = ''"
            />
            <p v-if="error" :id="errorId" class="text-caption text-error" role="alert">
              {{ error }}
            </p>
          </div>
          <BaseButton
            type="submit"
            class="w-full sm:w-[304px]"
            :disabled="!isComplete"
            :loading="isSubmitting"
          >
            {{ t('dashboard.pin.enter') }}
          </BaseButton>
        </div>
      </form>
    </main>
    <DashboardFooter />
  </div>
</template>
