<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter, type RouteLocationRaw } from 'vue-router'

import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import OtpInput from '@/components/auth/OtpInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { accountStatusRoute, safeRedirect } from '@/router/authGuard'
import { resendCode, verifyCode, type SignedInTrader } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

const OTP_LENGTH = 4

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

/**
 * Sign-in (`POST auth/sign-in`) and registration (`POST traders/register`) both get here with the
 * `otp_token` of the code they sent, sign-in also with the page to return to. Both come through
 * history state, so neither lands in the URL. The page is client-only (`routeRules` in
 * nuxt.config.ts), so it reads that state in setup.
 */
const state = router.options.history.state as { otpToken?: unknown; redirect?: unknown }
const otpToken = ref(typeof state.otpToken === 'string' ? state.otpToken : null)
const redirect = safeRedirect(state.redirect)

/** Dev-only `?previewPhone=` opens the screen without a code, for design comparison. */
const isPreview = import.meta.env.DEV && new URLSearchParams(location.search).has('previewPhone')

const code = ref('')
const error = ref('')
const isSubmitting = ref(false)

const isComplete = computed(() => code.value.length === OTP_LENGTH)

onMounted(() => {
  if (!otpToken.value && !isPreview) {
    router.replace({ name: 'login' })
  }
})

/**
 * `POST auth/verify` → a JWT and the account. An approved trader goes back to the page that asked
 * for sign-in (or home); the others get their account screen: a new registration is now under
 * review.
 */
async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value || !otpToken.value) {
    return
  }
  isSubmitting.value = true
  error.value = ''
  try {
    const session = await verifyCode(otpToken.value, code.value)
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
  } finally {
    isSubmitting.value = false
  }
}

/**
 * The last digit sends the code: no need to press «تأكيد» (it stays for a second try). Fires once
 * each time the code becomes complete, so a refused code is sent again only once it is retyped.
 */
watch(isComplete, (complete) => {
  if (complete) {
    void submit()
  }
})

function nextRoute(user: SignedInTrader): RouteLocationRaw {
  return accountStatusRoute(user.status) ?? redirect ?? { name: 'home' }
}

function onCodeChange(): void {
  error.value = ''
}

/** Seconds before the server takes another resend (from its `429`). */
const resendWait = ref(0)
const isResending = ref(false)
/** «أرسلنا كودا جديدا…», or why no new code was sent. */
const resendFeedback = ref('')

const { pause: stopCountdown, resume: startCountdown } = useIntervalFn(
  () => {
    resendWait.value = Math.max(0, resendWait.value - 1)
    if (!resendWait.value) {
      stopCountdown()
    }
  },
  1000,
  { immediate: false },
)

/**
 * `POST auth/resend`: a new code and a new `otp_token`, kept in history state too so a reload
 * verifies the latest code. Too early: `429` with `retry_after_seconds`, counted down on the link.
 */
async function resend(): Promise<void> {
  if (!otpToken.value || isResending.value || resendWait.value) {
    return
  }
  isResending.value = true
  resendFeedback.value = ''
  try {
    const challenge = await resendCode(otpToken.value)
    otpToken.value = challenge.otp_token
    rememberToken(challenge.otp_token)
    code.value = ''
    error.value = ''
    resendFeedback.value = t('auth.otp.resent')
  } catch (cause) {
    const wait = cause instanceof ApiError ? cause.field<number>('retry_after_seconds') : undefined
    if (cause instanceof ApiError && cause.status === 429 && typeof wait === 'number' && wait > 0) {
      resendWait.value = Math.ceil(wait)
      startCountdown()
    }
    if (!(cause instanceof ApiError && cause.field('reason') === 'cooldown')) {
      resendFeedback.value =
        cause instanceof ApiError && cause.status ? cause.message : t('errors.network')
    }
  } finally {
    isResending.value = false
  }
}

function rememberToken(token: string): void {
  const history = router.options.history
  history.replace(history.location, { ...history.state, otpToken: token })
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

    <div class="-mt-2 flex flex-col items-center gap-2 text-center">
      <p class="flex flex-wrap justify-center gap-2 text-body-md text-white">
        {{ t('auth.otp.noCode') }}
        <button
          type="button"
          class="text-accent underline-offset-4 transition-opacity hover:underline hover:opacity-90 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
          :disabled="!otpToken || isResending || resendWait > 0"
          @click="resend"
        >
          {{ resendWait ? t('auth.otp.resendIn', { seconds: resendWait }) : t('auth.otp.resend') }}
        </button>
      </p>
      <p v-if="resendFeedback" class="text-body-sm text-white" role="status">
        {{ resendFeedback }}
      </p>
    </div>
  </AuthCard>
</template>
