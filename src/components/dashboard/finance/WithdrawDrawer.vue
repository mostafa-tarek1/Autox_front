<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import BankAccountPicker from '@/components/account/BankAccountPicker.vue'
import { approvedBankAccounts, useAccountState } from '@/components/account/useAccountState'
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
import { useLocalizedText } from '@/composables/useLocalizedText'
import { BANK_ACCOUNT_LIMIT, saudiBanks } from '@/mocks/account'

/**
 * Supplier withdraw request (Figma "Add Product" set 800:9175): amount + one of the supplier's
 * approved bank accounts (the default preselected), confirmed with an OTP. The inline "add another
 * account" step (800:9173) sends the new account for the admin's review (variant 3); it shows as
 * «قيد المراجعة» in the profile and becomes selectable once approved. It is not offered once the
 * supplier has as many accounts as the API's `max`.
 */
const props = defineProps<{ withdrawable: number }>()
const emit = defineEmits<{ submitted: [payload: { amount: number; bankAccountId: string }] }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const localized = useLocalizedText()
const { state, saveBankAccount } = useAccountState()
const approvedAccounts = computed(() => approvedBankAccounts(state.bankAccounts))
const accountChoices = computed(() =>
  approvedAccounts.value.map((account) => {
    const bank = saudiBanks.find((entry) => entry.id === account.bankId)
    return {
      id: account.id,
      bankName: bank ? localized(bank.name) : account.bankId,
      iban: formatIban(account.iban),
    }
  }),
)

/** `accountSent`: the new account went to the admin for review (Figma 800:9175 variant 3). */
type Step = 'withdraw' | 'addAccount' | 'accountSent'
const step = ref<Step>('withdraw')

const isOtpOpen = ref(false)
const amount = ref('')
const selectedAccountId = ref<string | null>(null)
const errors = reactive<{ amount?: string; account?: string }>({})

const newAccount = reactive({ bankId: null as string | null, beneficiary: '', iban: '' })
const accountErrors = reactive<{ bankId?: string; beneficiary?: string; iban?: string }>({})

const bankOptions = computed(() =>
  saudiBanks.map((bank) => ({ value: bank.id, label: localized(bank.name) })),
)
function defaultAccountId(): string | null {
  const accounts = approvedAccounts.value
  return (accounts.find((account) => account.isDefault) ?? accounts[0])?.id ?? null
}

/** Every time the drawer opens it starts on the withdraw step with the default account selected. */
watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  step.value = 'withdraw'
  amount.value = ''
  selectedAccountId.value = defaultAccountId()
  errors.amount = errors.account = undefined
})

function onAmountInput(value: string): void {
  amount.value = value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
}

function submitWithdraw(): void {
  const value = Number.parseFloat(amount.value)
  errors.amount = !amount.value
    ? t('dashboard.finance.withdraw.errors.amountRequired')
    : !(value > 0)
      ? t('dashboard.finance.withdraw.errors.amountPositive')
      : value > props.withdrawable
        ? t('dashboard.finance.withdraw.errors.amountTooHigh')
        : undefined
  errors.account = selectedAccountId.value
    ? undefined
    : t('dashboard.finance.withdraw.errors.accountRequired')
  if (errors.amount || errors.account || !selectedAccountId.value) {
    return
  }
  // The withdrawal is confirmed with the OTP sent to the supplier's mobile (Figma 1298:13565).
  isOtpOpen.value = true
}

function confirmWithdraw(): void {
  if (!selectedAccountId.value) {
    return
  }
  emit('submitted', {
    amount: Number.parseFloat(amount.value),
    bankAccountId: selectedAccountId.value,
  })
  open.value = false
}

function openAddAccount(): void {
  newAccount.bankId = null
  newAccount.beneficiary = ''
  newAccount.iban = ''
  accountErrors.bankId = accountErrors.beneficiary = accountErrors.iban = undefined
  step.value = 'addAccount'
}

function submitNewAccount(): void {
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
    !newAccount.bankId
  ) {
    return
  }
  // New accounts go to the admin first and only become selectable once approved.
  saveBankAccount({
    bankId: newAccount.bankId,
    beneficiary: newAccount.beneficiary.trim(),
    iban: normalizeIban(newAccount.iban),
  })
  step.value = 'accountSent'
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
    :on-back="step !== 'withdraw' ? () => (step = 'withdraw') : undefined"
  >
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
          v-if="state.bankAccounts.length < BANK_ACCOUNT_LIMIT"
          variant="soft"
          class="self-start px-4"
          @click="openAddAccount"
        >
          <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.finance.withdraw.addAnother') }}
        </BaseButton>
      </div>

      <BaseButton type="submit" block>{{ t('dashboard.finance.withdraw.submit') }}</BaseButton>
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
      <BaseButton type="submit" block>{{ t('dashboard.finance.withdraw.add') }}</BaseButton>
    </form>
  </DashboardDrawer>

  <OtpDialog v-model:open="isOtpOpen" @confirmed="confirmWithdraw" />
</template>
