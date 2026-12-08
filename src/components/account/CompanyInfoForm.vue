<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import LegalIcon from '@/assets/icons/legal-document-01--stroke-rounded.svg'
import LocationIcon from '@/assets/icons/location-04--stroke-rounded.svg'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'

import { useFormValidation } from './useFormValidation'
import { digits, minLength, required, unifiedNumber, vatNumber } from './validators'

export interface CompanyFormValues {
  name: string
  commercialRegister: string
  taxNumber: string
  nationalAddress: string
  unifiedNumber: string
}

/**
 * "معلومات المؤسسة" edit form (Figma 339:5443): the company name, commercial register, VAT
 * number, national address and unified number. Documents are not re-uploaded here. The changes go
 * to the admin for review.
 */
const props = defineProps<{
  company: CompanyFormValues
  loading?: boolean
  serverErrors?: Partial<Record<keyof CompanyFormValues, string>>
}>()
const emit = defineEmits<{ save: [values: CompanyFormValues] }>()
const { t } = useI18n()

const { values, errors, check } = useFormValidation(
  { ...props.company },
  {
    name: [required, minLength(3)],
    commercialRegister: [required, digits(10)],
    taxNumber: [required, vatNumber],
    nationalAddress: [required],
    unifiedNumber: [required, unifiedNumber],
  },
)

function submit(): void {
  if (check()) {
    emit('save', {
      name: values.name.trim(),
      commercialRegister: values.commercialRegister.trim(),
      taxNumber: values.taxNumber.trim(),
      nationalAddress: values.nationalAddress.trim(),
      unifiedNumber: values.unifiedNumber.replace(/[\s-]/g, ''),
    })
  }
}
</script>

<template>
  <form class="flex flex-col gap-6" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-5">
      <TextField
        v-model="values.name"
        :label="t('account.company.companyName')"
        :placeholder="t('account.company.companyName')"
        :icon="BuildingIcon"
        :error="errors.name ?? serverErrors?.name"
        autocomplete="organization"
      />
      <TextField
        v-model="values.commercialRegister"
        :label="t('account.company.commercialRegister')"
        :icon="LegalIcon"
        :error="errors.commercialRegister ?? serverErrors?.commercialRegister"
        inputmode="numeric"
        dir="ltr"
        class="rtl:text-right"
      />
      <TextField
        v-model="values.taxNumber"
        :label="t('account.company.taxNumber')"
        :icon="LegalIcon"
        :error="errors.taxNumber ?? serverErrors?.taxNumber"
        inputmode="numeric"
        dir="ltr"
        class="rtl:text-right"
      />
      <TextField
        v-model="values.nationalAddress"
        :label="t('account.company.nationalAddress')"
        :placeholder="t('account.company.nationalAddressPlaceholder')"
        :icon="LocationIcon"
        :error="errors.nationalAddress ?? serverErrors?.nationalAddress"
        :maxlength="500"
      />
      <TextField
        v-model="values.unifiedNumber"
        :label="t('account.company.unifiedNumber')"
        :icon="FileIcon"
        :error="errors.unifiedNumber ?? serverErrors?.unifiedNumber"
        inputmode="numeric"
        dir="ltr"
        class="rtl:text-right"
      />
    </div>
    <BaseButton type="submit" class="self-start" :loading="loading">
      {{ t('account.company.submit') }}
    </BaseButton>
  </form>
</template>
