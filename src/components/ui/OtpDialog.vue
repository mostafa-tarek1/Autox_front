<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import OtpInput from '@/components/auth/OtpInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { verifyOtp } from '@/mocks/auth'

const OTP_LENGTH = 4

/**
 * "ادخال كود OTP" dialog (Figma 1192:16040) that guards a sensitive change: a new mobile number,
 * a bank account, a withdrawal or the dashboard PIN. Emits `confirmed` once the code checks out.
 */
const props = withDefaults(defineProps<{ title?: string; subtitle?: string }>(), {
  title: undefined,
  subtitle: undefined,
})
const emit = defineEmits<{ confirmed: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const errorId = useId()

const code = ref('')
const error = ref('')
const isSubmitting = ref(false)
const isComplete = computed(() => code.value.length === OTP_LENGTH)

watch(open, (isOpen) => {
  if (isOpen) {
    code.value = ''
    error.value = ''
  }
})

async function submit(): Promise<void> {
  if (!isComplete.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    const { valid } = await verifyOtp('', code.value)
    if (!valid) {
      error.value = t('auth.errors.otp')
      return
    }
    open.value = false
    emit('confirmed')
  } finally {
    isSubmitting.value = false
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
    :title="props.title ?? t('otp.title')"
  >
    <form class="flex flex-col gap-8" novalidate @submit.prevent="submit">
      <p class="text-body-sm text-ink">{{ props.subtitle ?? t('otp.subtitle') }}</p>
      <div class="flex flex-col items-center gap-8">
        <div class="flex flex-col items-center gap-2">
          <OtpInput
            v-model="code"
            :length="OTP_LENGTH"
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
          {{ t('otp.confirm') }}
        </BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
