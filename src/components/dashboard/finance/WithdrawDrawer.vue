<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import BankAccountPicker from '@/components/account/BankAccountPicker.vue'
import { BANK_CODES, bankLabel, saudiBanks } from '@/components/account/banks'
import {
  formatIban,
  normalizeIban,
  required,
  saudiIban,
  validate,
} from '@/components/account/validators'
import DashboardDrawer from '@/components/dashboard/shared/DashboardDrawer.vue'
import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import OtpDialog from '@/components/ui/OtpDialog.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useLocalizedText } from '@/composables/useLocalizedText'
import type { OtpChallenge } from '@/services/api/auth'
import {
  addBankAccount,
  fetchBankAccounts,
  fetchBanks,
  requestBankAccountCode,
  type ApiBankAccount,
  type SaudiBank,
} from '@/services/api/bankAccounts'
import { ApiError } from '@/services/api/client'
import {
  requestSupplierWithdrawal,
  requestSupplierWithdrawalCode,
} from '@/services/api/supplier/wallet'
import type { Withdrawal } from '@/services/api/wallet'

/**
 * Supplier withdraw request (Figma "Add Product" set 800:9175; spec 012 §2, 022 §4): amount + one
 * of the supplier's approved bank accounts (the default preselected), confirmed with the SMS code
 * `supplier/withdrawals/code` sends (Figma 1298:13565). The amount leaves the available balance at
 * once and waits for the admin's transfer. The inline "add another account" step (800:9173) is
 * confirmed with its own SMS code and sends the new account for the admin's review (variant 3); it
 * shows as «قيد المراجعة» in the profile and becomes selectable once approved. It is not offered
 * once the supplier has as many accounts as the API's `max`.
 */
const props = withDefaults(defineProps<{ withdrawable: number; minimum?: number }>(), {
  minimum: 0,
})
const emit = defineEmits<{ submitted: [withdrawal: Withdrawal] }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const localized = useLocalizedText()
const errorMessage = useApiErrorMessage()

const accounts = ref<ApiBankAccount[]>([])
const max = ref(0)
const isLoadingAccounts = ref(false)
const approvedAccounts = computed(() =>
  accounts.value.filter((account) => account.status === 'approved'),
)
const accountChoices = computed(() =>
  approvedAccounts.value.map((account) => ({
    id: String(account.id),
    bankName: bankLabel(account.bank_name, localized),
    iban: formatIban(account.iban),
  })),
)

/** `accountSent`: the new account went to the admin for review (Figma 800:9175 variant 3). */
type Step = 'withdraw' | 'addAccount' | 'accountSent'
const step = ref<Step>('withdraw')

const amount = ref('')
const selectedAccountId = ref<string | null>(null)
const errors = reactive<{ amount?: string; account?: string }>({})
/** A refusal that is not about a field: the code could not be sent, or the request was refused. */
const formError = ref('')
const isRequestingCode = ref(false)

const newAccount = reactive({ bankId: null as string | null, beneficiary: '', iban: '' })
const accountErrors = reactive<{ bankId?: string; beneficiary?: string; iban?: string }>({})

/** The banks by their IBAN code (spec 023 §13); the app's own list until the API answers. */
const apiBanks = ref<SaudiBank[] | null>(null)
const banks = computed<SaudiBank[]>(
  () =>
    apiBanks.value ??
    saudiBanks.map((bank) => ({ code: BANK_CODES[bank.id], name: localized(bank.name) })),
)
const bankOptions = computed(() =>
  banks.value.map((bank) => ({ value: bank.code, label: bank.name })),
)

/** What the code dialog confirms, with the challenge its code was sent with. */
const codeFor = ref<'withdraw' | 'account'>('withdraw')
const isOtpOpen = ref(false)
const challenge = ref<OtpChallenge['verification'] | null>(null)
/** Refused for a reason other than the code: the dialog closes and the drawer says why. */
const refused = ref(false)
const sent = ref<Withdrawal | null>(null)

function defaultAccountId(): string | null {
  const approved = approvedAccounts.value
  const preferred = approved.find((account) => account.is_default) ?? approved[0]
  return preferred ? String(preferred.id) : null
}

async function loadAccounts(): Promise<void> {
  isLoadingAccounts.value = true
  try {
    const list = await fetchBankAccounts('supplier')
    accounts.value = list.bank_accounts
    max.value = list.max
    if (!accountChoices.value.some((choice) => choice.id === selectedAccountId.value)) {
      selectedAccountId.value = defaultAccountId()
    }
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isLoadingAccounts.value = false
  }
}

async function loadBanks(): Promise<void> {
  if (apiBanks.value) {
    return
  }
  try {
    apiBanks.value = await fetchBanks('supplier')
  } catch {
    // The app's own list stays.
  }
}

/** Every time the drawer opens it starts on the withdraw step with the default account selected. */
watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  step.value = 'withdraw'
  amount.value = ''
  selectedAccountId.value = null
  errors.amount = errors.account = undefined
  formError.value = ''
  void loadAccounts()
})

/** Keeps the amount numeric: digits and one decimal point with up to two decimals. */
function onAmountInput(value: string): void {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [whole = '', ...decimals] = cleaned.split('.')
  amount.value = decimals.length ? `${whole}.${decimals.join('').slice(0, 2)}` : whole
}

function amountError(): string | undefined {
  const value = Number.parseFloat(amount.value)
  if (!amount.value) {
    return t('dashboard.finance.withdraw.errors.amountRequired')
  }
  if (!(value > 0)) {
    return t('dashboard.finance.withdraw.errors.amountPositive')
  }
  if (value > props.withdrawable) {
    return t('dashboard.finance.withdraw.errors.amountTooHigh')
  }
  if (value < props.minimum) {
    return t('dashboard.finance.withdraw.errors.amountBelowMinimum', {
      min: props.minimum.toFixed(2),
    })
  }
  return undefined
}

async function submitWithdraw(): Promise<void> {
  errors.amount = amountError()
  errors.account = selectedAccountId.value
    ? undefined
    : t('dashboard.finance.withdraw.errors.accountRequired')
  if (errors.amount || errors.account || isRequestingCode.value) {
    return
  }
  // The withdrawal is confirmed with the code sent to the supplier's mobile (Figma 1298:13565).
  isRequestingCode.value = true
  formError.value = ''
  try {
    challenge.value = await requestSupplierWithdrawalCode()
    codeFor.value = 'withdraw'
    refused.value = false
    isOtpOpen.value = true
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isRequestingCode.value = false
  }
}

async function sendWithdrawal(code: string): Promise<void> {
  if (!challenge.value || !selectedAccountId.value) {
    return
  }
  try {
    const reply = await requestSupplierWithdrawal({
      amount: amount.value,
      otp_token: challenge.value.otp_token,
      code,
      bank_account_id: Number(selectedAccountId.value),
    })
    sent.value = reply.data
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 422 && caught.code !== 'invalid_code') {
      // Refused (`below_minimum`, `insufficient_balance`, `withdrawals_held`…): the drawer says why.
      refused.value = true
      const onAmount = caught.fieldErrors.amount?.[0]
      if (onAmount) {
        errors.amount = onAmount
      } else {
        formError.value = errorMessage(caught)
      }
      return
    }
    throw caught
  }
}

function openAddAccount(): void {
  newAccount.bankId = null
  newAccount.beneficiary = ''
  newAccount.iban = ''
  accountErrors.bankId = accountErrors.beneficiary = accountErrors.iban = undefined
  formError.value = ''
  step.value = 'addAccount'
  void loadBanks()
}

/** The new account as the API takes it: the bank's Arabic name when the app knows the bank. */
function accountValues() {
  const local = saudiBanks.find((entry) => BANK_CODES[entry.id] === newAccount.bankId)
  const bank = banks.value.find((entry) => entry.code === newAccount.bankId)
  return {
    bankName: local?.name.ar ?? bank?.name ?? '',
    holder: newAccount.beneficiary.trim(),
    iban: normalizeIban(newAccount.iban),
  }
}

async function submitNewAccount(): Promise<void> {
  accountErrors.bankId = newAccount.bankId
    ? undefined
    : t('dashboard.finance.withdraw.errors.bankRequired')
  accountErrors.beneficiary = validate(newAccount.beneficiary, [required])
    ? t('dashboard.finance.withdraw.errors.beneficiaryRequired')
    : undefined
  accountErrors.iban = validate(newAccount.iban, [required, saudiIban])
    ? t('dashboard.finance.withdraw.errors.ibanInvalid')
    : undefined
  if (
    accountErrors.bankId ||
    accountErrors.beneficiary ||
    accountErrors.iban ||
    isRequestingCode.value
  ) {
    return
  }
  // Every new account is confirmed with an SMS code, then waits for the admin (spec 022 §4).
  isRequestingCode.value = true
  formError.value = ''
  try {
    challenge.value = await requestBankAccountCode('supplier')
    codeFor.value = 'account'
    refused.value = false
    isOtpOpen.value = true
  } catch (caught) {
    formError.value = errorMessage(caught)
  } finally {
    isRequestingCode.value = false
  }
}

const ACCOUNT_FIELDS = {
  bank_name: 'bankId',
  account_holder: 'beneficiary',
  iban: 'iban',
} as const

async function sendAccount(code: string): Promise<void> {
  if (!challenge.value) {
    return
  }
  try {
    const reply = await addBankAccount('supplier', accountValues(), challenge.value.otp_token, code)
    accounts.value = reply.data.bank_accounts
    max.value = reply.data.max
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 422) {
      // Refused details (or `bank_accounts_limit`): back to the form, which says why.
      refused.value = true
      let onField = false
      for (const [field, key] of Object.entries(ACCOUNT_FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          accountErrors[key] = message
          onField = true
        }
      }
      if (!onField) {
        formError.value = errorMessage(caught)
      }
      return
    }
    throw caught
  }
}

function verifyCode(code: string): Promise<void> {
  return codeFor.value === 'withdraw' ? sendWithdrawal(code) : sendAccount(code)
}

async function resendCode(): Promise<void> {
  challenge.value =
    codeFor.value === 'withdraw'
      ? await requestSupplierWithdrawalCode()
      : await requestBankAccountCode('supplier')
}

function afterCode(): void {
  if (refused.value) {
    return
  }
  if (codeFor.value === 'account') {
    step.value = 'accountSent'
    return
  }
  if (sent.value) {
    emit('submitted', sent.value)
    sent.value = null
  }
  open.value = false
}

function backToWithdraw(): void {
  step.value = 'withdraw'
  formError.value = ''
  selectedAccountId.value ??= defaultAccountId()
}

const title = computed(() =>
  step.value === 'withdraw'
    ? t('dashboard.finance.withdraw.title')
    : t('dashboard.finance.withdraw.addAccountTitle'),
)
</script>

<template>
  <DashboardDrawer
    v-model:open="open"
    :title="title"
    :on-back="step !== 'withdraw' ? backToWithdraw : undefined"
  >
    <p
      v-if="formError"
      class="mx-6 mt-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>

    <form
      v-if="step === 'withdraw'"
      class="flex flex-col gap-6 px-6 py-4"
      novalidate
      @submit.prevent="submitWithdraw"
    >
      <div class="flex items-center gap-3">
        <span
          class="grid size-10 shrink-0 place-items-center rounded-full bg-surface p-2 text-primary"
        >
          <WalletDoneIcon class="size-6" aria-hidden="true" />
        </span>
        <span class="text-body-sm text-ink">{{ t('dashboard.finance.withdraw.available') }}</span>
        <PriceTag
          :amount="withdrawable"
          decimals
          class="text-h4 text-primary [&_svg]:text-secondary"
        />
      </div>

      <div class="flex flex-col gap-4 [&_label]:text-muted">
        <TextField
          :model-value="amount"
          :label="t('dashboard.finance.withdraw.amount')"
          placeholder="0"
          inputmode="decimal"
          :error="errors.amount"
          @update:model-value="onAmountInput"
        />

        <BankAccountPicker
          v-model="selectedAccountId"
          :accounts="accountChoices"
          :legend="t('dashboard.finance.withdraw.account')"
          :error="errors.account"
        />

        <BaseButton
          v-if="!isLoadingAccounts && accounts.length < max"
          variant="soft"
          class="self-start px-4"
          @click="openAddAccount"
        >
          <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.finance.withdraw.addAnother') }}
        </BaseButton>
      </div>

      <BaseButton type="submit" block :loading="isRequestingCode">
        {{ t('dashboard.finance.withdraw.submit') }}
      </BaseButton>
    </form>

    <div v-else-if="step === 'accountSent'" class="px-6 py-4" role="status">
      <div class="flex flex-col items-center gap-2 rounded-2xl bg-surface px-6 py-12 text-center">
        <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
          <TickIcon class="size-8" aria-hidden="true" />
        </span>
        <p class="text-h4 text-ink">{{ t('dashboard.finance.withdraw.accountSent') }}</p>
        <p class="text-body-md text-secondary">
          {{ t('dashboard.finance.withdraw.accountSentHint') }}
        </p>
      </div>
    </div>

    <form
      v-else
      class="flex flex-col gap-6 px-6 py-4"
      novalidate
      @submit.prevent="submitNewAccount"
    >
      <div class="flex flex-col gap-[31px]">
        <SelectField
          v-model="newAccount.bankId"
          :options="bankOptions"
          :label="t('dashboard.finance.withdraw.bankName')"
          :placeholder="t('form.choose')"
          :error="accountErrors.bankId"
        />
        <TextField
          v-model="newAccount.beneficiary"
          :label="t('dashboard.finance.withdraw.beneficiary')"
          :placeholder="t('dashboard.finance.withdraw.beneficiaryPlaceholder')"
          autocomplete="name"
          :error="accountErrors.beneficiary"
        />
        <TextField
          :model-value="newAccount.iban"
          :label="t('dashboard.finance.withdraw.iban')"
          placeholder="SA00 0000 0000 0000 0000 0000"
          dir="ltr"
          :error="accountErrors.iban"
          @update:model-value="newAccount.iban = formatIban($event)"
        />
      </div>
      <BaseButton type="submit" block :loading="isRequestingCode">
        {{ t('dashboard.finance.withdraw.add') }}
      </BaseButton>
    </form>
  </DashboardDrawer>

  <OtpDialog
    v-model:open="isOtpOpen"
    :code-length="challenge?.code_length"
    :verify="verifyCode"
    :resend="resendCode"
    :resend-at="challenge?.resend_available_at"
    @confirmed="afterCode"
  />
</template>
