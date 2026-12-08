<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import SelectField from '@/components/form/SelectField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { fetchBanks, type PayoutScope, type SaudiBank } from '@/services/api/bankAccounts'

import { BANK_CODES, findBank, ibanBankCode, saudiBanks } from './banks'
import type { BankAccountValues } from './types'
import { useFormValidation } from './useFormValidation'
import { formatIban, minLength, normalizeIban, required, saudiIban } from './validators'

/**
 * Bank name, beneficiary and IBAN (Figma "add new" 675:18374). The banks come from the API, by
 * their IBAN code (spec 023 §13; the app's own list until it answers). Emits normalized values;
 * the parent decides what saving means (a code, then the API).
 */
const props = withDefaults(
  defineProps<{
    account?: BankAccountValues
    submitLabel: string
    loading?: boolean
    serverErrors?: Partial<Record<keyof BankAccountValues, string>>
    scope?: PayoutScope
  }>(),
  { account: undefined, loading: false, serverErrors: () => ({}), scope: 'trader' },
)
const emit = defineEmits<{ save: [values: BankAccountValues] }>()
const { t } = useI18n()
const localized = useLocalizedText()

const localBanks = computed<SaudiBank[]>(() =>
  saudiBanks.map((bank) => ({ code: BANK_CODES[bank.id], name: localized(bank.name) })),
)
const apiBanks = ref<SaudiBank[] | null>(null)
const banks = computed(() => apiBanks.value ?? localBanks.value)

onMounted(async () => {
  try {
    apiBanks.value = await fetchBanks(props.scope)
  } catch {
    // The app's own list stays.
  }
})

/**
 * A stored account's bank: the one its IBAN belongs to, else the one its name is. A stored name
 * that is neither stays selectable as it was typed.
 */
const storedName = props.account?.bankName ?? ''
const known = findBank(storedName)
const storedCode = props.account
  ? Object.values(BANK_CODES).includes(ibanBankCode(props.account.iban))
    ? ibanBankCode(props.account.iban)
    : known
      ? BANK_CODES[known.id]
      : ''
  : ''
const OTHER = 'other'

const bankOptions = computed(() => [
  ...banks.value.map((bank) => ({ value: bank.code, label: bank.name })),
  ...(storedName && !storedCode ? [{ value: OTHER, label: storedName }] : []),
])

const { values, errors, check } = useFormValidation(
  {
    bankId: storedCode || (storedName ? OTHER : ''),
    holder: props.account?.holder ?? '',
    iban: props.account ? formatIban(props.account.iban) : '',
  },
  { bankId: [required], holder: [required, minLength(3)], iban: [required, saudiIban] },
)

/** Keeps the IBAN readable while typing: upper-case, grouped in fours, 24 characters max. */
function onIbanInput(value: string): void {
  values.iban = formatIban(normalizeIban(value).slice(0, 24))
}

function submit(): void {
  if (!check()) {
    return
  }
  // Stored in Arabic when the app knows the bank, as before; else as the API names it.
  const local = saudiBanks.find((entry) => BANK_CODES[entry.id] === values.bankId)
  const bank = banks.value.find((entry) => entry.code === values.bankId)
  emit('save', {
    bankName: local?.name.ar ?? bank?.name ?? storedName,
    holder: values.holder.trim(),
    iban: normalizeIban(values.iban),
  })
}

defineExpose({ submit })
</script>

<template>
  <form class="flex flex-col gap-[31px]" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-[31px]">
      <SelectField
        :model-value="values.bankId || null"
        :options="bankOptions"
        :label="t('account.bank.bankName')"
        :placeholder="t('form.choose')"
        :error="errors.bankId ?? serverErrors.bankName"
        @update:model-value="values.bankId = $event ?? ''"
      />
      <TextField
        v-model="values.holder"
        :label="t('account.bank.beneficiary')"
        :placeholder="t('account.bank.beneficiaryPlaceholder')"
        :error="errors.holder ?? serverErrors.holder"
        autocomplete="name"
      />
      <TextField
        :model-value="values.iban"
        :label="t('account.bank.iban')"
        placeholder="SA00 0000 0000 0000 0000 0000"
        :error="errors.iban ?? serverErrors.iban"
        dir="ltr"
        inputmode="text"
        autocomplete="off"
        spellcheck="false"
        class="rtl:text-right placeholder:font-semibold!"
        sample-placeholder
        @update:model-value="onIbanInput"
      />
    </div>
    <slot name="actions">
      <BaseButton type="submit" :loading="loading" class="w-full sm:w-[238px] sm:self-start">
        {{ submitLabel }}
      </BaseButton>
    </slot>
  </form>
</template>
