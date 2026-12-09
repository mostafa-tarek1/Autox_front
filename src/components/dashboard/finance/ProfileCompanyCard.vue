<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import BuildingIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import AccountCard from '@/components/account/AccountCard.vue'
import AccountDetailList from '@/components/account/AccountDetailList.vue'
import CompanyInfoForm, { type CompanyFormValues } from '@/components/account/CompanyInfoForm.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import type { SupplierMe } from '@/services/api/supplier/account'

/**
 * «معلومات المؤسسة» of the supplier profile (Figma 800:9646), as the customer's card draws it: the
 * design's four lines from `GET supplier/me`. The API sends the organization's name and VAT number
 * only: the unified number, the national address and the documents have no field for a supplier,
 * so those lines stay empty. No call changes these details: «تعديل» opens the design's form, which
 * says so.
 */
const props = defineProps<{ me: SupplierMe | null }>()
const { t } = useI18n()

const isEditing = ref(false)

const company = computed<CompanyFormValues>(() => ({
  name: props.me?.organization_name ?? '',
  commercialRegister: props.me?.commercial_register ?? '',
  taxNumber: props.me?.vat_number ?? '',
  nationalAddress: '',
  unifiedNumber: '',
}))

/** The design's four lines: name, unified number, VAT number and national address. */
const details = computed(() => [
  { label: t('account.company.name'), value: company.value.name },
  { label: t('account.company.unifiedNumber'), value: company.value.unifiedNumber, ltr: true },
  { label: t('account.company.taxNumber'), value: company.value.taxNumber, ltr: true },
  { label: t('account.company.nationalAddress'), value: company.value.nationalAddress },
])
</script>

<template>
  <AccountCard :title="t('account.company.title')" :icon="BuildingIcon" heading-id="company-title">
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
    panel-class="max-w-[582px] px-5 pt-14 pb-8 sm:px-10"
    title-class="mb-6 text-h2"
    close-class="top-3 start-2.5"
    v-model:open="isEditing"
    :title="t('account.company.formTitle')"
  >
    <p
      class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ t('dashboard.supplierProfile.editUnavailable') }}
    </p>
    <CompanyInfoForm v-if="isEditing" :company="company" />
  </BaseModal>
</template>
