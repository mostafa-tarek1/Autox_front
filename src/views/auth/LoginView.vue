<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import PhoneOffIcon from '@/assets/icons/phone-off-01--stroke-standard.svg'
import UserAddIcon from '@/assets/icons/user-add-01--stroke-standard.svg'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthHeading from '@/components/auth/AuthHeading.vue'
import { isValidSaudiMobile } from '@/components/auth/validation'
import PhoneField from '@/components/form/PhoneField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { requestLoginOtp } from '@/mocks/auth'

const { t } = useI18n()
const router = useRouter()

const phone = ref('')
const touched = ref(false)
const isSubmitting = ref(false)

/** "هذا الرقم غير مسجل لدينا" toast (Figma 1292:12568), hidden again after 4s. */
const isUnregistered = ref(false)
const { start: hideLater, stop: cancelHide } = useTimeoutFn(
  () => (isUnregistered.value = false),
  4000,
  { immediate: false },
)

const isValid = computed(() => isValidSaudiMobile(phone.value))
const phoneError = computed(() =>
  touched.value && phone.value && !isValid.value ? t('auth.errors.phone') : '',
)

async function submit(): Promise<void> {
  touched.value = true
  if (!isValid.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    const { phone: sentTo, registered } = await requestLoginOtp(phone.value)
    if (!registered) {
      cancelHide()
      isUnregistered.value = true
      hideLater()
      return
    }
    await router.push({ name: 'verify-otp', state: { phone: sentTo, flow: 'login' } })
  } finally {
    isSubmitting.value = false
  }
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
      />
      <BaseButton type="submit" block :disabled="!isValid" :loading="isSubmitting">
        {{ t('auth.login.submit') }}
      </BaseButton>
    </form>

    <BaseButton :to="{ name: 'register' }" variant="outline">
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
        <span class="text-button text-error">{{ t('auth.login.unregistered') }}</span>
      </div>
    </Transition>
  </Teleport>
</template>
