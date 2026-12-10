<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import PersonalInfoForm from '@/components/account/PersonalInfoForm.vue'
import type { PersonalValues } from '@/components/account/types'
import ProfilePendingNotice from '@/components/dashboard/finance/ProfilePendingNotice.vue'
import ResultDialog from '@/components/shop/ResultDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import type { OtpChallenge } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import {
  cancelSupplierChangeRequest,
  requestSupplierPhoneChange,
  requestSupplierProfileChange,
  verifySupplierPhoneChange,
  type SupplierMe,
} from '@/services/api/supplier/account'

/**
 * «البيانات الشخصية» of the supplier profile (Figma 800:9646), as the customer's card draws it:
 * the contact's name, mobile and email from `GET supplier/me`, in the design's order. Every change
 * is a request to the admin (025 §18) and the old details stay until it is approved: the name and
 * email go together (`change-requests/profile`); a new mobile first gets a code on that number,
 * and the request opens once it is typed. Once approved, the supplier signs in with the new one.
 * A waiting request shows above the details and can be withdrawn.
 */
const props = defineProps<{ me: SupplierMe | null }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const isEditing = ref(false)
const isSaving = ref(false)
const isSentOpen = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<keyof PersonalValues, string>>>({})

const isOtpOpen = ref(false)
const challenge = ref<OtpChallenge | null>(null)
const newPhone = ref('')

/** «+966 551234567», as the design shows it. */
function displayPhone(phone: string): string {
  return phone.replace(/^\+966\s*/, '+966 ')
}

const profile = computed<PersonalValues>(() => ({
  name: props.me?.contact_name ?? '',
  email: props.me?.email ?? '',
  phone: (props.me?.phone ?? '').replace(/^\+966/, '0'),
}))

const details = computed(() => [
  { label: t('account.personal.name'), value: profile.value.name },
  { label: t('account.personal.phone'), value: displayPhone(props.me?.phone ?? ''), ltr: true },
  { label: t('account.personal.email'), value: profile.value.email, ltr: true },
])

/** A waiting request that touches this card: the name or email, or the mobile. */
const pendingProfile = computed(() => {
  const pending = props.me?.pending_changes?.profile
  return pending?.fields.some((field) => field === 'contact_name' || field === 'email')
    ? pending
    : null
})
const pendingPhone = computed(() => props.me?.pending_changes?.phone ?? null)

function startEditing(): void {
  formError.value = ''
  serverErrors.value = {}
  isEditing.value = true
}

/** The phone request's refusals about the new number (held by someone else, or the same one). */
const PHONE_CODES = ['change_not_possible', 'same_phone']

/**
 * The server's refusals by field; `false` when none is about a field. `phoneStep`: the refusal
 * answers the new number's request, so its code is about the phone.
 */
function readServerErrors(error: unknown, phoneStep: boolean): boolean {
  if (!(error instanceof ApiError)) {
    return false
  }
  const found: Partial<Record<keyof PersonalValues, string>> = {}
  if (phoneStep && error.code && PHONE_CODES.includes(error.code)) {
    found.phone = error.message
  }
  const name = error.fieldErrors.contact_name?.[0]
  const email = error.fieldErrors.email?.[0]
  const phone = error.fieldErrors.phone?.[0]
  if (name) {
    found.name = name
  }
  if (email) {
    found.email = email
  }
  if (phone) {
    found.phone ??= phone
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
  let phoneStep = false
  try {
    if (values.name !== profile.value.name || values.email !== profile.value.email) {
      const form = new FormData()
      form.append('contact_name', values.name)
      form.append('email', values.email)
      await requestSupplierProfileChange(form)
      emit('changed')
      if (values.phone === profile.value.phone) {
        isEditing.value = false
        isSentOpen.value = true
        return
      }
    }
    if (values.phone !== profile.value.phone) {
      // On a refusal here, a request for the name or email may have gone already.
      phoneStep = true
      challenge.value = await requestSupplierPhoneChange(values.phone)
      newPhone.value = values.phone
      isEditing.value = false
      isOtpOpen.value = true
      return
    }
    // Nothing changed: the API says so (`nothing_to_change`) for the fields it keeps.
    await requestSupplierProfileChange(new FormData())
  } catch (caught) {
    if (!readServerErrors(caught, phoneStep)) {
      formError.value = errorMessage(caught)
    }
  } finally {
    isSaving.value = false
  }
}

/** A wrong or expired code keeps the dialog open with the server's message. */
async function confirmPhone(code: string): Promise<void> {
  if (!challenge.value) {
    return
  }
  await verifySupplierPhoneChange(challenge.value.otp_token, code)
  challenge.value = null
  emit('changed')
  isSentOpen.value = true
}

async function resendPhoneCode(): Promise<void> {
  challenge.value = await requestSupplierPhoneChange(newPhone.value)
}

const cancellingId = ref<number | null>(null)
const cancelError = ref('')

async function withdraw(id: number): Promise<void> {
  if (cancellingId.value) {
    return
  }
  cancellingId.value = id
  cancelError.value = ''
  try {
    await cancelSupplierChangeRequest(id)
  } catch (caught) {
    cancelError.value = errorMessage(caught)
  } finally {
    cancellingId.value = null
    // Withdrawn, or decided meanwhile (`409 not_cancellable`): either way the page reads it again.
    emit('changed')
  }
}
</script>

<template>
  <AccountCard :title="t('account.personal.title')" :icon="UserIcon" heading-id="personal-title">
    <template #action>
      <BaseButton variant="soft" :disabled="!me" @click="startEditing">
        {{ t('account.edit') }}
      </BaseButton>
    </template>
    <p
      v-if="cancelError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ cancelError }}
    </p>
    <ProfilePendingNotice
      v-if="pendingPhone"
      :text="
        t('dashboard.supplierProfile.pendingPhone', {
          phone: `\u2066${displayPhone(pendingPhone.phone)}\u2069`,
        })
      "
      :created-at="pendingPhone.created_at"
      :loading="cancellingId === pendingPhone.id"
      @cancel="withdraw(pendingPhone.id)"
    />
    <ProfilePendingNotice
      v-if="pendingProfile"
      :text="t('dashboard.supplierProfile.pendingProfile')"
      :created-at="pendingProfile.created_at"
      :loading="cancellingId === pendingProfile.id"
      @cancel="withdraw(pendingProfile.id)"
    />
    <AccountDetailList v-if="me" :items="details" />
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
      email-optional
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

  <ResultDialog
    v-model:open="isSentOpen"
    :message="t('account.review.title')"
    :description="t('account.review.subtitle')"
    :action-label="t('account.review.ok')"
    @action="isSentOpen = false"
  />
</template>
