<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import PersonalInfoForm from '@/components/account/PersonalInfoForm.vue'
import type { PersonalValues } from '@/components/account/types'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { SupplierMe } from '@/services/api/supplier/account'

/**
 * «البيانات الشخصية» of the supplier profile (Figma 800:9646), as the customer's card draws it:
 * the contact's name, email and mobile from `GET supplier/me`. The API has no call that changes
 * them (the admin keeps the supplier's account): «تعديل» opens the design's form, which says so.
 */
const props = defineProps<{ me: SupplierMe | null }>()
const { t } = useI18n()

const isEditing = ref(false)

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
  { label: t('account.personal.email'), value: profile.value.email, ltr: true },
  { label: t('account.personal.phone'), value: displayPhone(props.me?.phone ?? ''), ltr: true },
])
</script>

<template>
  <AccountCard :title="t('account.personal.title')" :icon="UserIcon" heading-id="personal-title">
    <template #action>
      <BaseButton variant="soft" :disabled="!me" @click="isEditing = true">
        {{ t('account.edit') }}
      </BaseButton>
    </template>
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
    :title="t('account.personal.title')"
  >
    <p
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ t('dashboard.supplierProfile.editUnavailable') }}
    </p>
    <PersonalInfoForm v-if="isEditing" :profile="profile" />
  </BaseModal>
</template>
