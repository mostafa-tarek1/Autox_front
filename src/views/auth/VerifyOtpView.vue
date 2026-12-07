<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter, type RouteLocationRaw } from 'vue-router'

import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import OtpInput from '@/components/auth/OtpInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { verifyOtp, type AuthFlow } from '@/mocks/auth'
import { accountStatusRoute, safeRedirect } from '@/router/authGuard'
import { verifyCode, type SignedInTrader } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

const OTP_LENGTH = 4

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

/**
 * Sign-in gets here with the `otp_token` of `POST auth/sign-in` and the page to return to; the
 * registration (still on mock data) with the phone. Both come through history state, so neither
 * lands in the URL.
 */
const state = (history.state ?? {}) as {
  otpToken?: string
  redirect?: string | null
  phone?: string
  flow?: AuthFlow
}

/** Dev-only `?previewPhone=` lets the screen be opened directly for design comparison. */
const previewPhone = import.meta.env.DEV
  ? (new URLSearchParams(location.search).get('previewPhone') ?? undefined)
  : undefined
const otpToken = state.otpToken
const phone = state.phone ?? previewPhone
const flow = state.flow
const redirect = safeRedirect(state.redirect)

const code = ref('')
const error = ref('')
const isSubmitting = ref(false)

const isComplete = computed(() => code.value.length === OTP_LENGTH)

onMounted(() => {
  if (!otpToken && !phone) {
    router.replace({ name: 'login' })
  }
})

async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  error.value = ''
  try {
    if (otpToken) {
      await verifySignIn(otpToken)
    } else if (phone) {
      await verifyRegistration(phone)
    }
  } finally {
    isSubmitting.value = false
  }
}

/**
 * `POST auth/verify` → a JWT and the account. An approved trader goes back to the page that asked
 * for sign-in (or home); the others get their account screen.
 */
async function verifySignIn(token: string): Promise<void> {
  try {
    const session = await verifyCode(token, code.value)
    auth.startSession(session.token)
    await router.replace(nextRoute(session.user))
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 403) {
      await router.replace({ name: 'account-suspended' })
      return
    }
    error.value =
      cause instanceof ApiError && cause.status === 400
        ? t('auth.errors.otp')
        : cause instanceof ApiError && cause.status
          ? cause.message
          : t('errors.network')
  }
}

function nextRoute(user: SignedInTrader): RouteLocationRaw {
  return accountStatusRoute(user.status) ?? redirect ?? { name: 'home' }
}

/** Registration is not wired yet: a new account waits for approval. */
async function verifyRegistration(registeredPhone: string): Promise<void> {
  const { valid } = await verifyOtp(registeredPhone, code.value)
  if (!valid) {
    error.value = t('auth.errors.otp')
    return
  }
  await router.replace(flow === 'register' ? { name: 'pending-approval' } : { name: 'home' })
}

function onCodeChange(): void {
  error.value = ''
}
</script>

<template>
  <AuthCard aria-labelledby="otp-title">
    <AuthHeading
      title-id="otp-title"
      :title="t('auth.otp.title')"
      :subtitle="t('auth.otp.subtitle')"
    />

    <form class="flex w-full flex-col items-center gap-6" novalidate @submit.prevent="submit">
      <OtpInput
        v-model="code"
        :length="OTP_LENGTH"
        :invalid="Boolean(error)"
        described-by="otp-error"
        @update:model-value="onCodeChange"
      />
      <p v-if="error" id="otp-error" class="-mt-2 text-body-sm text-white" role="alert">
        {{ error }}
      </p>
      <BaseButton
        type="submit"
        block
        class="max-w-[304px]"
        :disabled="!isComplete"
        :loading="isSubmitting"
      >
        {{ t('auth.otp.submit') }}
      </BaseButton>
    </form>
  </AuthCard>
</template>
