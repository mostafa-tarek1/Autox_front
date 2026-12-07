<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import OtpInput from '@/components/auth/OtpInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useResendCountdown } from '@/composables/useResendCountdown'
import { verifyOtp } from '@/mocks/auth'
import { ApiError } from '@/services/api/client'

/**
 * "ادخال كود OTP" dialog (Figma 1192:16040) that guards a sensitive change: a new mobile number,
 * a bank account, a withdrawal or the dashboard PIN. Emits `confirmed` once the code checks out.
 *
 * With `verify` the code goes to the API (the call that needs it: add a bank account, request a
 * withdrawal…): the dialog stays open on a refusal and shows the server's message. Without it
 * (screens still on mock data) the mock check is used.
 */
const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    /** Where the code went (`masked_identifier`). */
    maskedPhone?: string
    codeLength?: number
    verify?: (code: string) => Promise<void>
    /** Asks for a new code (`429` with a cooldown is shown as the server says). */
    resend?: () => Promise<void>
    /** When another code can be asked for (`resend_available_at`): counted down on the link. */
    resendAt?: string | null
  }>(),
  {
    title: undefined,
    subtitle: undefined,
    maskedPhone: undefined,
    codeLength: 4,
    verify: undefined,
    resend: undefined,
    resendAt: null,
  },
)
const emit = defineEmits<{ confirmed: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const errorId = useId()

const code = ref('')
const error = ref('')
const notice = ref('')
const isSubmitting = ref(false)
const isResending = ref(false)
const isComplete = computed(() => code.value.length === props.codeLength)
const { seconds: resendWait, waitFor, waitUntil } = useResendCountdown()

const subtitleText = computed(
  () =>
    props.subtitle ??
    (props.maskedPhone ? t('otp.sentTo', { phone: props.maskedPhone }) : t('otp.subtitle')),
)

watch(open, (isOpen) => {
  if (isOpen) {
    code.value = ''
    error.value = ''
    notice.value = ''
  }
})

/** Each new code (the first, then every resend) says when the next one can be asked for. */
watch(
  () => [open.value, props.resendAt] as const,
  ([isOpen, resendAt]) => {
    if (isOpen) {
      waitUntil(resendAt)
    }
  },
  { immediate: true },
)

async function check(): Promise<boolean> {
  if (props.verify) {
    try {
      await props.verify(code.value)
      return true
    } catch (caught) {
      error.value = errorMessage(caught)
      return false
    }
  }
  const { valid } = await verifyOtp('', code.value)
  if (!valid) {
    error.value = t('auth.errors.otp')
  }
  return valid
}

async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  error.value = ''
  notice.value = ''
  try {
    if (await check()) {
      open.value = false
      emit('confirmed')
    }
  } finally {
    isSubmitting.value = false
  }
}

/** The last digit sends the code, as on the sign-in screen; «تأكيد» stays for a second try. */
watch(isComplete, (complete) => {
  if (complete && open.value) {
    void submit()
  }
})

async function requestAgain(): Promise<void> {
  if (!props.resend || isResending.value || resendWait.value) {
    return
  }
  isResending.value = true
  error.value = ''
  notice.value = ''
  try {
    await props.resend()
    code.value = ''
    notice.value = t('otp.resent')
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 429) {
      waitFor(caught.field<number>('retry_after_seconds'))
    }
    error.value = errorMessage(caught)
  } finally {
    isResending.value = false
  }
}
</script>

<template>
  <BaseModal
    v-model:open="open"
    tone="surface"
    panel-class="max-w-[582px] px-5 py-14 sm:px-10"
    title-class="mb-4 text-h2"
    close-class="top-4 start-4"
    :dismissible="!isSubmitting"
    :title="props.title ?? t('otp.title')"
  >
    <form class="flex flex-col gap-8" novalidate @submit.prevent="submit">
      <p class="text-body-sm text-ink">
        <bdi>{{ subtitleText }}</bdi>
      </p>
      <div class="flex flex-col items-center gap-8">
        <div class="flex flex-col items-center gap-2">
          <OtpInput
            v-model="code"
            :length="codeLength"
            tone="light"
            :invalid="Boolean(error)"
            :described-by="error ? errorId : undefined"
            @update:model-value="error = ''"
          />
          <p v-if="error" :id="errorId" class="text-caption text-error" role="alert">
            {{ error }}
          </p>
          <p v-else-if="notice" class="text-caption text-success" role="status">{{ notice }}</p>
        </div>
        <BaseButton
          type="submit"
          class="w-full sm:w-[304px]"
          :disabled="!isComplete"
          :loading="isSubmitting"
        >
          {{ t('otp.confirm') }}
        </BaseButton>
        <button
          v-if="resend"
          type="button"
          class="text-body-sm text-primary underline-offset-4 hover:underline disabled:opacity-50"
          :disabled="isResending || resendWait > 0"
          @click="requestAgain"
        >
          {{ resendWait ? t('otp.resendIn', { seconds: resendWait }) : t('otp.resend') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
