<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import NoteIcon from '@/assets/icons/note-01--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import InstallmentProviderPicker from '@/components/billing/InstallmentProviderPicker.vue'
import CheckboxField from '@/components/form/CheckboxField.vue'
import PageHero from '@/components/layout/PageHero.vue'
import StepCard from '@/components/billing/StepCard.vue'
import VoucherSuccessModal from '@/components/billing/VoucherSuccessModal.vue'
import PhoneField from '@/components/form/PhoneField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { installmentFeeRates, type InstallmentProvider } from '@/mocks/billing'

const { t } = useI18n()

const form = reactive<{
  customerName: string
  phone: string
  note: string
  amount: string
  invoiceMatches: boolean
  provider: InstallmentProvider | null
  acceptedTerms: boolean
}>({
  customerName: '',
  phone: '',
  note: '',
  amount: '',
  invoiceMatches: false,
  provider: null,
  acceptedTerms: false,
})
const submitted = ref(false)
const isSubmitting = ref(false)
const showSuccess = ref(false)

const errors = computed(() => {
  if (!submitted.value) {
    return {}
  }
  const amount = Number(form.amount)
  return {
    customerName: form.customerName.trim()
      ? undefined
      : t('billing.voucherForm.errors.customerName'),
    phone: /^5\d{8}$/.test(form.phone) ? undefined : t('billing.voucherForm.errors.phone'),
    amount:
      Number.isFinite(amount) && amount > 0 ? undefined : t('billing.voucherForm.errors.amount'),
    provider: form.provider ? undefined : t('billing.voucherForm.errors.provider'),
    acceptedTerms: form.acceptedTerms ? undefined : t('billing.voucherForm.errors.terms'),
  }
})

/** "المبلغ / الرسوم / المبلغ النهائي" under the installment choice (Figma 490:7757). */
const summary = computed(() => {
  const amount = Math.max(0, Number(form.amount) || 0)
  const fees = form.provider
    ? Math.round(amount * installmentFeeRates[form.provider] * 100) / 100
    : 0
  return [
    { key: 'amount', value: amount },
    { key: 'fees', value: fees },
    { key: 'total', value: amount + fees },
  ] as const
})

const hasErrors = computed(() => Object.values(errors.value).some(Boolean))

async function submit(): Promise<void> {
  submitted.value = true
  if (hasErrors.value) {
    return
  }
  isSubmitting.value = true
  // UI phase: simulate the API round-trip.
  await new Promise((resolve) => setTimeout(resolve, 600))
  isSubmitting.value = false
  showSuccess.value = true
}
</script>

<template>
  <PageHero
    :title="t('billing.createVoucher')"
    :breadcrumbs="[
      { label: t('nav.home'), to: { name: 'home' } },
      { label: t('billing.vouchers'), to: { name: 'vouchers' } },
    ]"
  />

  <div class="bg-surface py-8">
    <div
      class="page-container flex flex-col-reverse gap-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex flex-col gap-3">
        <h2 class="text-[26px]/9 font-bold text-ink sm:text-h1">
          {{ t('billing.voucherForm.welcome') }}
        </h2>
        <p class="text-h3 text-secondary">{{ t('billing.voucherForm.intro') }}</p>
      </div>
      <BaseButton :to="{ name: 'voucher-transactions' }" class="w-fit">
        <template #icon><FileIcon class="size-5" aria-hidden="true" /></template>
        {{ t('billing.transactionsDetails') }}
      </BaseButton>
    </div>
  </div>

  <form class="page-container flex flex-col gap-6" novalidate @submit.prevent="submit">
    <StepCard
      :step="1"
      :title="t('billing.voucherForm.customerInfo')"
      title-id="voucher-customer"
      class="sm:pb-7"
    >
      <TextField
        v-model="form.customerName"
        :label="t('billing.voucherForm.customerName')"
        :placeholder="t('billing.voucherForm.customerNamePlaceholder')"
        sample-placeholder
        :icon="UserIcon"
        :error="errors.customerName"
        autocomplete="name"
        required
      />
      <PhoneField
        v-model="form.phone"
        :label="t('billing.voucherForm.phone')"
        :placeholder="t('billing.voucherForm.phone')"
        :error="errors.phone"
      />
      <TextField
        v-model="form.note"
        :label="t('billing.voucherForm.note')"
        :placeholder="t('billing.voucherForm.notePlaceholder')"
        sample-placeholder
        :icon="NoteIcon"
      />
    </StepCard>

    <StepCard
      :step="2"
      :title="t('billing.voucherForm.amountTitle')"
      title-id="voucher-amount"
      class="sm:pb-7"
    >
      <TextField
        v-model="form.amount"
        type="number"
        :label="t('billing.voucherForm.amountLabel')"
        placeholder="0"
        sample-placeholder
        :error="errors.amount"
        required
      />
      <CheckboxField v-model="form.invoiceMatches">{{
        t('billing.voucherForm.invoiceMatches')
      }}</CheckboxField>
      <hr class="my-[11px] border-line" />
      <InstallmentProviderPicker
        v-model="form.provider"
        :label="t('billing.voucherForm.installmentMethod')"
        :error="errors.provider"
      />
      <dl class="mt-[11px] flex flex-col items-start gap-4 rounded-xl bg-surface p-3">
        <div v-for="row in summary" :key="row.key" class="flex items-center gap-4">
          <dt class="min-w-[82px] text-body-md text-black">
            {{ t(`billing.voucherForm.summary.${row.key}`) }}
          </dt>
          <dd>
            <PriceTag
              :amount="row.value"
              :class="row.key === 'total' ? 'text-h4 text-primary' : 'text-body-md text-ink'"
            />
          </dd>
        </div>
      </dl>
    </StepCard>

    <StepCard :step="3" :title="t('billing.voucherForm.confirmation')" title-id="voucher-confirm">
      <CheckboxField
        v-model="form.acceptedTerms"
        :error="errors.acceptedTerms"
        class="min-h-7 justify-center"
      >
        <i18n-t keypath="billing.voucherForm.acceptTerms" tag="span" scope="global">
          <template #terms>
            <RouterLink
              to="/terms"
              class="font-semibold text-match underline underline-offset-2"
              target="_blank"
            >
              {{ t('billing.voucherForm.terms') }}
            </RouterLink>
          </template>
        </i18n-t>
      </CheckboxField>
    </StepCard>

    <div class="flex justify-start">
      <BaseButton type="submit" class="w-full sm:w-[238px]" :loading="isSubmitting">
        {{ t('billing.voucherForm.submit') }}
      </BaseButton>
    </div>
  </form>

  <VoucherSuccessModal v-model:open="showSuccess" />
</template>
