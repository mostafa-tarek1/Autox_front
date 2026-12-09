<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import PhoneOffIcon from '@/assets/icons/phone-off-01--stroke-standard.svg'
import UserAddIcon from '@/assets/icons/user-add-01--stroke-standard.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import { isValidSaudiMobile } from '@/components/auth/validation'
import PhoneField from '@/components/form/PhoneField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { safeRedirect, safeSupplierRedirect } from '@/router/authGuard'
import { signIn } from '@/services/api/auth'
import { ApiError, type ApiSession } from '@/services/api/client'
import { supplierSignIn } from '@/services/api/supplier/auth'

/**
 * `session`: whose sign-in this is. The supplier dashboard's (`/dashboard/login`, spec 004) looks
 * the same but asks `supplier/auth/sign-in`, has no «انشاء حساب جديد» (the administration creates
 * suppliers) and goes on to `/dashboard/verify`.
 */
const props = withDefaults(defineProps<{ session?: ApiSession }>(), { session: 'trader' })
const isSupplier = computed(() => props.session === 'supplier')

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const phone = ref('')
const touched = ref(false)
const isSubmitting = ref(false)
/** The server's own message (too many tries, SMS provider down…), in the UI language. */
const serverError = ref('')

/** "هذا الرقم غير مسجل لدينا" toast (Figma 1292:12568), hidden again after 4s. */
const isUnregistered = ref(false)
const { start: hideLater, stop: cancelHide } = useTimeoutFn(
  () => (isUnregistered.value = false),
  4000,
  { immediate: false },
)

const isValid = computed(() => isValidSaudiMobile(phone.value))
const phoneError = computed(() =>
  touched.value && phone.value && !isValid.value ? t('auth.errors.phone') : serverError.value,
)

/**
 * `POST auth/sign-in` sends the code and returns its `otp_token`, which the OTP screen gets through
 * history state with the code's length and the page to return to (`?redirect=`), so none lands in
 * the URL.
 */
async function submit(): Promise<void> {
  touched.value = true
  if (!isValid.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  serverError.value = ''
  try {
    const challenge = await (isSupplier.value ? supplierSignIn : signIn)(phone.value)
    await router.push({
      name: isSupplier.value ? 'supplier-verify' : 'verify-otp',
      state: {
        otpToken: challenge.otp_token,
        resendAt: challenge.verification.resend_available_at ?? null,
        codeLength: challenge.verification.code_length,
        flow: 'login',
        redirect: isSupplier.value
          ? safeSupplierRedirect(route.query.redirect)
          : safeRedirect(route.query.redirect),
      },
    })
  } catch (error) {
    await onSignInError(error)
  } finally {
    isSubmitting.value = false
  }
}

async function onSignInError(error: unknown): Promise<void> {
  if (error instanceof ApiError && error.status === 404) {
    cancelHide()
    isUnregistered.value = true
    hideLater()
    return
  }
  if (error instanceof ApiError && error.status === 403) {
    await router.push(
      isSupplier.value
        ? {
            name: 'dashboard-suspended',
            state: { reason: error.field<string | null>('status_reason') ?? null },
          }
        : { name: 'account-suspended' },
    )
    return
  }
  serverError.value = error instanceof ApiError && error.status ? error.message : t('errors.network')
}
</script>

<template>
  <AuthCard aria-labelledby="login-title">
    <AuthHeading
      title-id="login-title"
      :title="t('auth.login.title')"
      :subtitle="t('auth.login.subtitle')"
    />

    <form class="flex w-full flex-col gap-6" novalidate @submit.prevent="submit">
      <PhoneField
        v-model="phone"
        :bordered="false"
        :placeholder="t('auth.fields.phone')"
        :error="phoneError"
        size="sm"
        class="[&_label]:sr-only"
        :label="t('auth.fields.phone')"
        @focusout="touched = true"
        @update:model-value="serverError = ''"
      />
      <BaseButton type="submit" block :disabled="!isValid" :loading="isSubmitting">
        {{ t('auth.login.submit') }}
      </BaseButton>
    </form>

    <BaseButton v-if="!isSupplier" :to="{ name: 'register' }" variant="outline">
      <template #icon><UserAddIcon class="size-5" aria-hidden="true" /></template>
      {{ t('auth.login.createAccount') }}
    </BaseButton>
  </AuthCard>

  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="isUnregistered"
        role="alert"
        class="fixed top-24 start-4 z-50 flex w-[379px] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_4px_16px_rgb(0_0_0/0.16)] xl:start-[120px]"
      >
        <span class="grid size-[52px] shrink-0 place-items-center rounded-xl bg-surface text-error">
          <PhoneOffIcon class="size-6" aria-hidden="true" />
        </span>
        <span class="text-button text-error">{{
          isSupplier ? t('dashboard.signIn.unregistered') : t('auth.login.unregistered')
        }}</span>
      </div>
    </Transition>
  </Teleport>
</template>
