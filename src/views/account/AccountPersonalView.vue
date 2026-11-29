<script setup lang="ts">
import BaseModal from '@/components/ui/BaseModal.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import PersonalInfoForm from '@/components/account/PersonalInfoForm.vue'
import { useAccountState } from '@/components/account/useAccountState'
import BaseButton from '@/components/ui/BaseButton.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import type { AccountProfile } from '@/mocks/account'

const { t } = useI18n()
const { state, updateProfile } = useAccountState()
const isEditing = ref(false)
const isOtpOpen = ref(false)
/** Changes waiting for the OTP: a new mobile number is confirmed by a code sent to it. */
const pending = ref<Pick<AccountProfile, 'name' | 'phone' | 'email'> | null>(null)

/** Displays 0551234567 as +966 551234567, matching the design. */
const internationalPhone = computed(() => `+966 ${state.profile.phone.replace(/^0/, '')}`)

const details = computed(() => [
  { label: t('account.personal.name'), value: state.profile.name },
  { label: t('account.personal.email'), value: state.profile.email, ltr: true },
  { label: t('account.personal.phone'), value: internationalPhone.value, ltr: true },
])

function save(values: Pick<AccountProfile, 'name' | 'phone' | 'email'>): void {
  isEditing.value = false
  if (values.phone !== state.profile.phone) {
    pending.value = values
    isOtpOpen.value = true
    return
  }
  updateProfile(values)
}

function confirmPhone(): void {
  if (pending.value) {
    updateProfile(pending.value)
    pending.value = null
  }
}
</script>

<template>
  <AccountCard :title="t('account.personal.title')" :icon="UserIcon" heading-id="personal-title">
    <template #action>
      <BaseButton variant="soft" @click="isEditing = true">{{ t('account.edit') }}</BaseButton>
    </template>
    <AccountDetailList :items="details" />
  </AccountCard>

  <BaseModal
    tone="surface"
    panel-class="max-w-[582px] px-5 py-14 sm:px-10"
    title-class="mb-6 text-h2"
    close-class="top-3 start-2.5"
    v-model:open="isEditing"
    :title="t('account.personal.title')"
  >
    <PersonalInfoForm v-if="isEditing" :profile="state.profile" @save="save" />
  </BaseModal>

  <OtpDialog v-model:open="isOtpOpen" @confirmed="confirmPhone" />
</template>
