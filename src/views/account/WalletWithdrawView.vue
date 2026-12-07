<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import BankAccountPicker from '@/components/account/BankAccountPicker.vue'
import StepCard from '@/components/account/StepCard.vue'
import { approvedBankAccounts, useAccountState } from '@/components/account/useAccountState'
import { useFormValidation } from '@/components/account/useFormValidation'
import { required, type Validator } from '@/components/account/validators'
import TextField from '@/components/form/TextField.vue'
import BackButton from '@/components/layout/BackButton.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'

/**
 * Trader withdrawal: the amount, then one of the trader's approved bank accounts (the default one
 * preselected). New accounts are added from "الحسابات البنكية" and wait for the admin's approval.
 */
const { t } = useI18n()
const router = useRouter()
const { state } = useAccountState()

const approvedAccounts = computed(() => approvedBankAccounts(state.bankAccounts))

/** A positive amount that the withdrawable balance can cover. */
const withdrawableAmount: Validator = (value) => {
  const amount = Number(value)
  if (!(amount > 0)) {
    return { key: 'wallet.withdrawForm.amountInvalid' }
  }
  return amount > state.wallet.withdrawable ? { key: 'wallet.withdrawForm.amountTooHigh' } : null
}

const { values, errors, check } = useFormValidation(
  {
    amount: '',
    bankAccountId:
      (approvedAccounts.value.find((account) => account.isDefault) ?? approvedAccounts.value[0])
        ?.id ?? '',
  },
  {
    amount: [required, withdrawableAmount],
    bankAccountId: [required],
  },
)

const isSubmitting = ref(false)
const isOtpOpen = ref(false)
const isDone = ref(false)

/** Keeps the amount numeric (digits and one decimal point with two decimals). */
function onAmountInput(value: string): void {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [whole = '', ...decimals] = cleaned.split('.')
  values.amount = decimals.length ? `${whole}.${decimals.join('').slice(0, 2)}` : whole
}

/** A withdrawal is confirmed with the OTP sent to the mobile number (Figma 1298:13542). */
function submit(): void {
  if (check()) {
    isOtpOpen.value = true
  }
}

async function send(): Promise<void> {
  isSubmitting.value = true
  // Mock request until the withdrawal endpoint exists.
  await new Promise((resolve) => setTimeout(resolve, 600))
  isSubmitting.value = false
  isDone.value = true
}

watch(isDone, (open, wasOpen) => {
  if (wasOpen && !open) {
    router.push({ name: 'wallet' })
  }
})
</script>

<template>
  <div class="page-container flex flex-col">
    <header class="flex flex-col gap-3 pt-8 pb-[33px]">
      <div class="flex min-w-0 items-center gap-3">
        <BackButton :fallback="{ name: 'wallet' }" tone="line" />
        <h1 class="text-h1 text-ink">{{ t('wallet.withdrawForm.title') }}</h1>
      </div>
      <p class="text-h3 text-secondary">{{ t('wallet.withdrawForm.subtitle') }}</p>
    </header>

    <form
      class="flex flex-col gap-[31px] rounded-3xl bg-white p-5 shadow-card sm:p-8"
      novalidate
      @submit.prevent="submit"
    >
      <StepCard :step="1" :title="t('wallet.withdrawForm.amountStep')">
        <div class="sm:px-4">
          <TextField
            :model-value="values.amount"
            :label="t('wallet.withdrawForm.amount')"
            placeholder="0"
            sample-placeholder
            inputmode="decimal"
            :error="errors.amount"
            @update:model-value="onAmountInput"
          />
        </div>
      </StepCard>

      <StepCard :step="2" :title="t('wallet.withdrawForm.bankStep')">
        <div class="flex flex-col gap-4 sm:px-4">
          <BankAccountPicker
            :model-value="values.bankAccountId || null"
            :accounts="approvedAccounts"
            :legend="t('wallet.withdrawForm.chooseAccount')"
            :error="errors.bankAccountId"
            @update:model-value="values.bankAccountId = $event ?? ''"
          />
          <RouterLink
            :to="{ name: 'account-bank' }"
            class="flex items-center gap-1 self-start text-body-sm text-primary transition-opacity hover:opacity-70"
          >
            <AddIcon class="size-4" aria-hidden="true" />
            {{ t('wallet.withdrawForm.addAccount') }}
          </RouterLink>
        </div>
      </StepCard>

      <BaseButton type="submit" :loading="isSubmitting" class="w-full sm:w-[238px] sm:self-start">
        {{ t('wallet.withdrawForm.submit') }}
      </BaseButton>
    </form>
  </div>

  <OtpDialog v-model:open="isOtpOpen" @confirmed="send" />

  <BaseModal
    v-model:open="isDone"
    tone="surface"
    panel-class="max-w-[320px] rounded-2xl px-6 py-12"
    close-class="top-2 start-2"
  >
    <div class="flex flex-col items-center gap-2 text-center" role="status">
      <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
        <TickIcon class="size-8" aria-hidden="true" />
      </span>
      <p class="text-h4 text-secondary">{{ t('wallet.withdrawForm.sent') }}</p>
    </div>
  </BaseModal>
</template>
