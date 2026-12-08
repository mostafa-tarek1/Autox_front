<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import PersonalInfoForm from '@/components/account/PersonalInfoForm.vue'
import type { PersonalValues } from '@/components/account/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { requestPhoneChange, updateProfile, verifyPhoneChange } from '@/services/api/account'
import type { OtpChallenge } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { useAuthStore } from '@/stores/auth'

/**
 * «البيانات الشخصية»: name and email are saved at once (`PATCH traders/me`). A new mobile number
 * gets a code first; confirming it changes the number at once and signs every other device out,
 * so the new token replaces this one (spec 022 §3).
 */
const { t } = useI18n()
const auth = useAuthStore()
const errorMessage = useApiErrorMessage()

const isEditing = ref(false)
const isSaving = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<keyof PersonalValues, string>>>({})
const notice = ref('')

const isOtpOpen = ref(false)
const challenge = ref<OtpChallenge | null>(null)
const newPhone = ref('')

/** «+966 551234567», as the design shows it. */
function displayPhone(phone: string): string {
  return phone.replace(/^\+966\s*/, '+966 ')
}

/** `+966501234567` → `0501234567`, the format the form takes. */
function localPhone(phone: string): string {
  return phone.replace(/^\+966/, '0')
}

const profile = computed<PersonalValues>(() => ({
  name: auth.account?.name ?? '',
  email: auth.account?.email ?? '',
  phone: localPhone(auth.account?.phone ?? ''),
}))

const details = computed(() => [
  { label: t('account.personal.name'), value: profile.value.name },
  { label: t('account.personal.email'), value: profile.value.email, ltr: true },
  { label: t('account.personal.phone'), value: displayPhone(auth.account?.phone ?? ''), ltr: true },
])

function startEditing(): void {
  formError.value = ''
  serverErrors.value = {}
  notice.value = ''
  isEditing.value = true
}

function readServerErrors(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false
  }
  const fields: Array<keyof PersonalValues> = ['name', 'email', 'phone']
  const found: Partial<Record<keyof PersonalValues, string>> = {}
  for (const field of fields) {
    const message = error.fieldErrors[field]?.[0]
    if (message) {
      found[field] = message
    }
  }
  // `409 phone_taken`, `422 same_phone`: about the new number.
  if (error.code === 'phone_taken' || error.code === 'same_phone') {
    found.phone = error.message
  }
  serverErrors.value = found
  return Object.keys(found).length > 0
}

async function save(values: PersonalValues): Promise<void> {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  formError.value = ''
  serverErrors.value = {}
  try {
    if (values.name !== profile.value.name || values.email !== profile.value.email) {
      const reply = await updateProfile({ name: values.name, email: values.email })
      auth.account = reply.data
      notice.value = reply.message
    }
    if (values.phone !== profile.value.phone) {
      challenge.value = await requestPhoneChange(values.phone)
      newPhone.value = values.phone
      isEditing.value = false
      isOtpOpen.value = true
      return
    }
    isEditing.value = false
  } catch (caught) {
    if (!readServerErrors(caught)) {
      formError.value = errorMessage(caught)
    }
  } finally {
    isSaving.value = false
  }
}

/** The new token must be kept: the one this page used is revoked by the change. */
async function confirmPhone(code: string): Promise<void> {
  if (!challenge.value) {
    return
  }
  const reply = await verifyPhoneChange(challenge.value.otp_token, code)
  const { token, ...account } = reply.data
  auth.startSession(token)
  auth.account = account
  notice.value = reply.message
  challenge.value = null
}

async function resendPhoneCode(): Promise<void> {
  challenge.value = await requestPhoneChange(newPhone.value)
}
</script>

<template>
  <AccountCard :title="t('account.personal.title')" :icon="UserIcon" heading-id="personal-title">
    <template #action>
      <BaseButton variant="soft" :disabled="!auth.account" @click="startEditing">
        {{ t('account.edit') }}
      </BaseButton>
    </template>
    <p
      v-if="notice"
      class="mb-4 rounded-xl bg-success/10 p-3 text-body-md text-success"
      role="status"
    >
      {{ notice }}
    </p>
    <AccountDetailList v-if="auth.account" :items="details" />
    <p v-else class="py-6 text-center text-body-md text-secondary" role="status">
      {{ t('account.loading') }}
    </p>
  </AccountCard>

  <BaseModal
    tone="surface"
    panel-class="max-w-[582px] px-5 py-14 sm:px-10"
    title-class="mb-6 text-h2"
    close-class="top-3 start-2.5"
    v-model:open="isEditing"
    :dismissible="!isSaving"
    :title="t('account.personal.title')"
  >
    <p
      v-if="formError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>
    <PersonalInfoForm
      v-if="isEditing"
      :profile="profile"
      :loading="isSaving"
      :server-errors="serverErrors"
      @save="save"
    />
  </BaseModal>

  <OtpDialog
    v-model:open="isOtpOpen"
    :code-length="challenge?.verification.code_length"
    :verify="confirmPhone"
    :resend="resendPhoneCode"
    :resend-at="challenge?.verification.resend_available_at"
  />
</template>
