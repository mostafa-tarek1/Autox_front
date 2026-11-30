<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useLocalizedText } from '@/composables/useLocalizedText'
import { saudiBanks, type BankAccount } from '@/mocks/account'

import { formatIban } from './validators'

/**
 * The bank account a withdrawal goes to: one radio card per approved account (the default one is
 * preselected by the parent and marked). Shared by the trader's and the supplier's withdrawals.
 */
defineProps<{ accounts: BankAccount[]; legend: string; error?: string }>()
const selected = defineModel<string | null>({ default: null })
const { t } = useI18n()
const localized = useLocalizedText()

const bankName = (bankId: string) => {
  const bank = saudiBanks.find((entry) => entry.id === bankId)
  return bank ? localized(bank.name) : bankId
}
</script>

<template>
  <fieldset class="flex flex-col gap-2" :aria-invalid="error ? true : undefined">
    <legend class="mb-2 text-body-sm text-muted">{{ legend }}</legend>
    <label
      v-for="account in accounts"
      :key="account.id"
      class="flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-4 py-3 transition-colors"
      :class="selected === account.id ? 'border-accent' : 'border-line hover:border-accent/60'"
    >
      <input
        v-model="selected"
        type="radio"
        name="withdraw-account"
        :value="account.id"
        class="peer sr-only"
      />
      <span
        class="grid size-5 shrink-0 place-items-center rounded-full border bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        :class="selected === account.id ? 'border-accent' : 'border-line'"
        aria-hidden="true"
      >
        <span v-if="selected === account.id" class="size-3.5 rounded-full bg-accent" />
      </span>
      <span class="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span class="flex flex-wrap items-center gap-2 text-body-sm text-ink">
          {{ bankName(account.bankId) }}
          <span
            v-if="account.isDefault"
            class="rounded-full bg-surface px-2 py-0.5 text-caption text-primary"
          >
            {{ t('account.bank.default') }}
          </span>
        </span>
        <span dir="ltr" class="text-body-sm text-ink tabular-nums">{{
          formatIban(account.iban)
        }}</span>
      </span>
    </label>
    <p v-if="!accounts.length" class="rounded-xl bg-surface p-4 text-body-sm text-secondary">
      {{ t('account.bank.noApproved') }}
    </p>
    <p v-if="error" class="text-caption text-error" role="alert">{{ error }}</p>
  </fieldset>
</template>
