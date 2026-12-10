<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import BankAccountPicker from '@/components/account/BankAccountPicker.vue'
import { bankLabel } from '@/components/account/banks'
import StepCard from '@/components/account/StepCard.vue'
import type { BankAccountChoice } from '@/components/account/types'
import { useFormValidation } from '@/components/account/useFormValidation'
import { required, type Validator } from '@/components/account/validators'
import TextField from '@/components/form/TextField.vue'
import BackButton from '@/components/layout/BackButton.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { OtpChallenge } from '@/services/api/auth'
import { fetchBankAccounts } from '@/services/api/bankAccounts'
import { ApiError } from '@/services/api/client'
import { amount } from '@/services/api/types'
import {
  fetchPayoutAccount,
  fetchWallet,
  requestWithdrawal,
  requestWithdrawalCode,
} from '@/services/api/wallet'

/**
 * Trader withdrawal (spec 012 §1, 022 §4): the amount, then one of the trader's approved bank
 * accounts (the default one preselected), confirmed with an SMS code. The amount leaves the
 * balance at once and is held until the admin transfers it. New accounts are added from
 * "الحسابات البنكية" and wait for the admin's approval.
 */
const { t } = useI18n()
const router = useRouter()
const localized = useLocalizedText()
const errorMessage = useApiErrorMessage()

const balance = ref(0)
const minimum = ref(0)
const accounts = ref<BankAccountChoice[]>([])
const isLoading = ref(true)
const loadError = ref('')

/** Above zero but under the smallest amount the API takes (`min_withdrawal`). */
function isBelowMinimum(value: string): boolean {
  const requested = Number(value)
  return requested > 0 && requested < minimum.value
}

/** A positive amount, at least the minimum, and within the balance. */
const withdrawableAmount: Validator = (value) => {
  const requested = Number(value)
  if (!(requested > 0)) {
    return { key: 'wallet.withdrawForm.amountInvalid' }
  }
  if (isBelowMinimum(value)) {
    return { key: 'wallet.withdrawForm.amountBelowMinimum', params: { min: minimum.value } }
  }
  return requested > balance.value ? { key: 'wallet.withdrawForm.amountTooHigh' } : null
}

const validation = useFormValidation(
  { amount: '', bankAccountId: '' },
  { amount: [required, withdrawableAmount], bankAccountId: [required] },
)
const { values, check } = validation

/** The minimum is written as the page writes money («1,000»): validator params are plain numbers. */
const errors = computed(() =>
  validation.errors.value.amount && isBelowMinimum(values.amount)
    ? {
        ...validation.errors.value,
        amount: t('wallet.withdrawForm.amountBelowMinimum', {
          min: minimum.value.toLocaleString('en-US', { maximumFractionDigits: 2 }),
        }),
      }
    : validation.errors.value,
)

onMounted(async () => {
  try {
    const [wallet, list, payout] = await Promise.all([
      fetchWallet(),
      fetchBankAccounts('trader'),
      fetchPayoutAccount(),
    ])
    balance.value = amount(wallet.balance)
    minimum.value = amount(payout.min_withdrawal)
    const approved = list.bank_accounts.filter((account) => account.status === 'approved')
    accounts.value = approved.map((account) => ({
      id: String(account.id),
      bankName: bankLabel(account.bank_name, localized),
      iban: account.iban,
    }))
    const preferred = approved.find((account) => account.is_default) ?? approved[0]
    values.bankAccountId = preferred ? String(preferred.id) : ''
  } catch (caught) {
    loadError.value = errorMessage(caught)
  } finally {
    isLoading.value = false
  }
})

const isSubmitting = ref(false)
const isOtpOpen = ref(false)
const isDone = ref(false)
const formError = ref('')
const challenge = ref<OtpChallenge['verification'] | null>(null)
/** Refused for a reason other than the code: the dialog closes and the form says why. */
const refused = ref(false)

const canSubmit = computed(() => !isLoading.value && !loadError.value && accounts.value.length > 0)

/** Keeps the amount numeric (digits and one decimal point with two decimals). */
function onAmountInput(value: string): void {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [whole = '', ...decimals] = cleaned.split('.')
  values.amount = decimals.length ? `${whole}.${decimals.join('').slice(0, 2)}` : whole
}

/** A withdrawal is confirmed with the code sent to the mobile number (Figma 1298:13542). */
async function submit(): Promise<void> {
  if (!check() || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  formError.value = ''
  try {
    challenge.value = await requestWithdrawalCode()
    refused.value = false
    isOtpOpen.value = true
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isSubmitting.value = false
  }
}

async function send(code: string): Promise<void> {
  if (!challenge.value) {
    return
  }
  try {
    await requestWithdrawal({
      amount: values.amount,
      bank_account_id: Number(values.bankAccountId),
      otp_token: challenge.value.otp_token,
      code,
    })
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 422 && caught.code !== 'invalid_code') {
      refused.value = true
      formError.value = errorMessage(caught)
      return
    }
    throw caught
  }
}

function afterCode(): void {
  if (!refused.value) {
    isDone.value = true
  }
}

async function resend(): Promise<void> {
  challenge.value = await requestWithdrawalCode()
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

    <p
      v-if="loadError || formError"
      class="mb-6 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ loadError || formError }}
    </p>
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
            :accounts="accounts"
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

      <BaseButton
        type="submit"
        :loading="isSubmitting"
        :disabled="!canSubmit"
        class="w-full sm:w-[238px] sm:self-start"
      >
        {{ t('wallet.withdrawForm.submit') }}
      </BaseButton>
    </form>
  </div>

  <OtpDialog
    v-model:open="isOtpOpen"
    :code-length="challenge?.code_length"
    :verify="send"
    :resend="resend"
    :resend-at="challenge?.resend_available_at"
    @confirmed="afterCode"
  />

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
