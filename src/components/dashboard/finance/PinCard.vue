<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import ViewOffIcon from '@/assets/icons/view-off-slash--stroke-rounded.svg'
import ViewIcon from '@/assets/icons/view--stroke-rounded.svg'
import LockIcon from '@/assets/icons/security-lock--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { supplierPin } from '@/mocks/dashboard'

/**
 * "رمز PIN" card of the supplier profile (Figma 800:9646): the PIN, hidden until asked for. Editing
 * asks for the OTP first (1301:13592), then the new PIN (1301:13617).
 */
const { t } = useI18n()
const headingId = useId()

const pin = ref(supplierPin)
const isVisible = ref(false)
const isOtpOpen = ref(false)
const isNewPinOpen = ref(false)
const isSaved = ref(false)
const newPin = ref('')
const error = ref('')

function openNewPin(): void {
  newPin.value = ''
  error.value = ''
  isNewPinOpen.value = true
}

function save(): void {
  if (!/^\d{4}$/.test(newPin.value)) {
    error.value = t('dashboard.pin.invalidFormat')
    return
  }
  pin.value = newPin.value
  isNewPinOpen.value = false
  isSaved.value = true
}
</script>

<template>
  <AccountCard :title="t('dashboard.pin.title')" :icon="LockIcon" :heading-id="headingId">
    <template #action>
      <BaseButton variant="soft" @click="isOtpOpen = true">{{ t('account.edit') }}</BaseButton>
    </template>
    <div class="flex flex-col items-start gap-1">
      <span class="text-body-sm text-secondary">{{ t('dashboard.pin.yourPin') }}</span>
      <span class="flex items-center gap-2">
        <span dir="ltr" class="text-body-lg text-ink tabular-nums">
          {{ isVisible ? pin : '****' }}
        </span>
        <button
          type="button"
          class="text-secondary transition-colors hover:text-primary"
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

  <OtpDialog v-model:open="isOtpOpen" @confirmed="openNewPin" />

  <BaseModal
    v-model:open="isNewPinOpen"
    tone="surface"
    panel-class="max-w-[582px] px-5 py-14 sm:px-10"
    title-class="mb-8 text-h2"
    close-class="top-4 start-4"
    :title="t('dashboard.pin.newTitle')"
  >
    <form class="flex flex-col items-center gap-8" novalidate @submit.prevent="save">
      <TextField
        v-model="newPin"
        class="w-full"
        :label="t('dashboard.pin.newLabel')"
        :placeholder="t('dashboard.pin.newPlaceholder')"
        inputmode="numeric"
        maxlength="4"
        autocomplete="off"
        :error="error"
      />
      <BaseButton type="submit" class="w-full sm:w-[304px]">{{ t('otp.confirm') }}</BaseButton>
    </form>
  </BaseModal>

  <ProductsSuccessModal v-model:open="isSaved" :message="t('dashboard.pin.saved')" />
</template>
