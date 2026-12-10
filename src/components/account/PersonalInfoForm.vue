<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import MailIcon from '@/assets/icons/mail-01--stroke-rounded.svg'
import PhoneIcon from '@/assets/icons/smart-phone-01--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'

import type { PersonalValues } from './types'
import { useFormValidation } from './useFormValidation'
import { email, minLength, optional, required, saudiMobile } from './validators'

const props = defineProps<{
  profile: PersonalValues
  loading?: boolean
  /** Shown only: the fields cannot be changed and there is nothing to save. */
  readonly?: boolean
  /** The email may be left empty (a supplier's, 025 §18). */
  emailOptional?: boolean
  /** The server's refusals by field (`name`, `email`, `phone`). */
  serverErrors?: Partial<Record<keyof PersonalValues, string>>
}>()
const emit = defineEmits<{ save: [profile: PersonalValues] }>()
const { t } = useI18n()

const { values, errors, check } = useFormValidation(
  { name: props.profile.name, phone: props.profile.phone, email: props.profile.email },
  {
    name: [required, minLength(3)],
    phone: [required, saudiMobile],
    email: props.emailOptional ? [optional(email)] : [required, email],
  },
)

function submit(): void {
  if (check()) {
    emit('save', {
      name: values.name.trim(),
      phone: values.phone.replace(/\s/g, ''),
      email: values.email.trim(),
    })
  }
}
</script>

<template>
  <form class="flex flex-col gap-6" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-5">
      <TextField
        v-model="values.name"
        :disabled="readonly"
        :label="t('account.personal.fullName')"
        :icon="UserIcon"
        :error="errors.name ?? serverErrors?.name"
        autocomplete="name"
      />
      <TextField
        v-model="values.email"
        :disabled="readonly"
        type="email"
        :label="t('account.personal.email')"
        :icon="MailIcon"
        :error="errors.email ?? serverErrors?.email"
        autocomplete="email"
        dir="ltr"
        class="rtl:text-right"
      />
      <TextField
        v-model="values.phone"
        :disabled="readonly"
        :label="t('account.personal.phone')"
        :icon="PhoneIcon"
        :error="errors.phone ?? serverErrors?.phone"
        autocomplete="tel-national"
        dir="ltr"
        class="rtl:text-right"
      />
    </div>
    <BaseButton v-if="!readonly" type="submit" class="self-start px-10" :loading="loading">{{
      t('account.save')
    }}</BaseButton>
  </form>
</template>
