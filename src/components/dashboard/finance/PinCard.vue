<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import ViewOffIcon from '@/assets/icons/view-off-slash--stroke-rounded.svg'
import ViewIcon from '@/assets/icons/view--stroke-rounded.svg'
import LockIcon from '@/assets/icons/security-lock--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import type { OtpChallenge } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import {
  fetchSupplierPin,
  requestSupplierPinCode,
  saveSupplierPin,
} from '@/services/api/supplier/pin'

import { PIN_LENGTH, useSupplierPin } from './useSupplierPin'

/**
 * "رمز PIN" card of the supplier profile (Figma 800:9646; spec 022 §5): the PIN, hidden until asked
 * for. Editing asks for the SMS code first (1301:13592), then the new PIN (1301:13617); both go to
 * the API together (`PUT supplier/pin`), so a wrong code brings the code dialog back with the new PIN
 * kept. Before the supplier picks one (on its first WhatsApp link, or here) the card says so; when
 * wrong tries locked the links (`links_locked`, or a link of this tab answered `423`), it says that
 * changing the PIN unlocks them.
 */
const { t } = useI18n()
const headingId = useId()
const errorMessage = useApiErrorMessage()
const { linksLocked, setLocked, markUnlocked } = useSupplierPin()

const pin = ref<string | null>(null)
const pinLength = ref(PIN_LENGTH)
const isLoading = ref(true)
const cardError = ref('')
/** The PIN could not be read: neither it nor "not chosen yet" is shown. */
const loadFailed = ref(false)

const isVisible = ref(false)
const isRequestingCode = ref(false)
const isOtpOpen = ref(false)
const isNewPinOpen = ref(false)
const isSaving = ref(false)
const isSaved = ref(false)
const challenge = ref<OtpChallenge['verification'] | null>(null)
/** The code typed in the dialog, sent with the new PIN. */
const code = ref('')
/** The new PIN a wrong code sent back to the code dialog: the next code saves it. */
const retryPin = ref<string | null>(null)
const newPin = ref('')
const error = ref('')

onMounted(async () => {
  try {
    const current = await fetchSupplierPin()
    pin.value = current.pin
    pinLength.value = current.pin_length
    if (current.links_locked !== undefined) {
      setLocked(current.links_locked)
    }
  } catch (caught) {
    cardError.value = errorMessage(caught)
    loadFailed.value = true
  } finally {
    isLoading.value = false
  }
})

/** «تعديل»: the SMS code first (Figma 1301:13592). */
async function startChange(): Promise<void> {
  if (isRequestingCode.value) {
    return
  }
  isRequestingCode.value = true
  cardError.value = ''
  try {
    challenge.value = await requestSupplierPinCode()
    retryPin.value = null
    isOtpOpen.value = true
  } catch (caught) {
    cardError.value = errorMessage(caught)
  } finally {
    isRequestingCode.value = false
  }
}

async function resendCode(): Promise<void> {
  challenge.value = await requestSupplierPinCode()
}

async function save(value: string, typedCode: string): Promise<void> {
  if (!challenge.value) {
    return
  }
  const reply = await saveSupplierPin({
    pin: value,
    otp_token: challenge.value.otp_token,
    code: typedCode,
  })
  pin.value = reply.data.pin
  pinLength.value = reply.data.pin_length
  // Changing the PIN unlocks every link (C-282).
  markUnlocked()
}

/** The code is only checked with the new PIN; after a wrong one it saves the kept PIN at once. */
async function acceptCode(typed: string): Promise<void> {
  if (retryPin.value === null) {
    code.value = typed
    return
  }
  code.value = typed
  await save(retryPin.value, typed)
}

function afterCode(): void {
  if (retryPin.value !== null) {
    retryPin.value = null
    isSaved.value = true
    return
  }
  newPin.value = ''
  error.value = ''
  isNewPinOpen.value = true
}

async function submitPin(): Promise<void> {
  if (isSaving.value) {
    return
  }
  if (!new RegExp(`^\\d{${pinLength.value}}$`).test(newPin.value)) {
    error.value = t('dashboard.pin.invalidFormat')
    return
  }
  isSaving.value = true
  error.value = ''
  try {
    await save(newPin.value, code.value)
    isNewPinOpen.value = false
    isSaved.value = true
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      // A wrong or expired code: typed again in the code dialog, the PIN is kept.
      retryPin.value = newPin.value
      isNewPinOpen.value = false
      isOtpOpen.value = true
      return
    }
    error.value =
      (caught instanceof ApiError && caught.fieldErrors.pin?.[0]) || errorMessage(caught)
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <AccountCard :title="t('dashboard.pin.title')" :icon="LockIcon" :heading-id="headingId">
    <template #action>
      <BaseButton
        variant="soft"
        :disabled="isLoading"
        :loading="isRequestingCode"
        @click="startChange"
      >
        {{ t('account.edit') }}
      </BaseButton>
    </template>
    <p
      v-if="cardError"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ cardError }}
    </p>
    <p
      v-if="linksLocked"
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-sm text-ink"
      role="alert"
    >
      <LockIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ t('dashboard.pin.lockedInProfile') }}
    </p>
    <p v-if="isLoading" class="text-body-md text-secondary" role="status">
      {{ t('account.loading') }}
    </p>
    <p v-else-if="!pin && !loadFailed" class="text-body-md text-secondary">
      {{ t('dashboard.pin.notSet') }}
    </p>
    <div v-else-if="pin" class="flex flex-col items-start gap-1">
      <span class="text-body-sm text-secondary">{{ t('dashboard.pin.yourPin') }}</span>
      <span class="flex items-center gap-2">
        <span dir="ltr" class="text-body-lg text-ink tabular-nums">
          {{ isVisible ? pin : '****' }}
        </span>
        <button
          type="button"
          class="text-primary transition-opacity hover:opacity-70"
          :aria-label="isVisible ? t('dashboard.pin.hide') : t('dashboard.pin.show')"
          :aria-pressed="isVisible"
          @click="isVisible = !isVisible"
        >
          <ViewIcon v-if="isVisible" class="size-4" aria-hidden="true" />
          <ViewOffIcon v-else class="size-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  </AccountCard>

  <OtpDialog
    v-model:open="isOtpOpen"
    :code-length="challenge?.code_length"
    :verify="acceptCode"
    :resend="resendCode"
    :resend-at="challenge?.resend_available_at"
    @confirmed="afterCode"
  />

  <BaseModal
    v-model:open="isNewPinOpen"
    tone="surface"
    panel-class="max-w-[582px] px-5 py-14 sm:px-10"
    title-class="mb-8 text-h2"
    close-class="top-4 start-4"
    :dismissible="!isSaving"
    :title="t('dashboard.pin.newTitle')"
  >
    <form class="flex flex-col items-center gap-8" novalidate @submit.prevent="submitPin">
      <TextField
        v-model="newPin"
        class="w-full"
        :label="t('dashboard.pin.newLabel')"
        :placeholder="t('dashboard.pin.newPlaceholder')"
        inputmode="numeric"
        :maxlength="pinLength"
        autocomplete="off"
        :error="error"
      />
      <BaseButton type="submit" class="w-full sm:w-[304px]" :loading="isSaving">
        {{ t('otp.confirm') }}
      </BaseButton>
    </form>
  </BaseModal>

  <ProductsSuccessModal v-model:open="isSaved" :message="t('dashboard.pin.saved')" />
</template>
