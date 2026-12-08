<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import WalletIcon from '@/assets/icons/wallet-02--duotone-rounded.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import WalletRemoveIcon from '@/assets/icons/wallet-remove-01--duotone-rounded.svg'
import InfoHint from '@/components/account/InfoHint.vue'
import WalletBalanceCard from '@/components/account/WalletBalanceCard.vue'
import WalletTransactionsTable, {
  type WalletRow,
} from '@/components/account/WalletTransactionsTable.vue'
import WithdrawalRequests from '@/components/account/WithdrawalRequests.vue'
import PageHero from '@/components/layout/PageHero.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { openProtectedFile } from '@/composables/useProtectedFile'
import { amount } from '@/services/api/types'
import {
  cancelWithdrawal,
  fetchWallet,
  fetchWithdrawals,
  type Wallet,
  type Withdrawal,
} from '@/services/api/wallet'

/**
 * «المحفظة» (Figma 588:12932, specs 009 §6 and 012 §1): the balance with what a pending withdrawal
 * holds, the movements (20 per page, newest first), and the withdrawal requests with their status.
 * A pending request can be cancelled: its amount returns to the balance.
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate, formatDateTime } = useDateTime()

const wallet = ref<Wallet | null>(null)
const page = ref(1)
const isLoading = ref(true)
const error = ref('')

const withdrawals = ref<Withdrawal[]>([])
const withdrawalsError = ref('')
const cancelling = ref<string | null>(null)
const opening = ref<string | null>(null)

const breadcrumbs = computed(() => [
  { label: t('nav.home'), to: { name: 'home' } },
  { label: t('wallet.title') },
])

const balance = computed(() => amount(wallet.value?.balance))
const reserved = computed(() => amount(wallet.value?.reserved))
const totalPages = computed(() => wallet.value?.meta.last_page ?? 1)

/**
 * The design's names for the entry types it shows; the others keep the API's label. (The design's
 * «سحب عمولة دفع بطاقة» and «ايداع» have no entry type yet.)
 */
const OPERATION_COPY: Readonly<Record<string, string>> = {
  payment: 'wallet.operations.purchase',
  return_refund: 'wallet.operations.returnRefund',
  withdrawal: 'wallet.operations.walletWithdrawal',
}

const rows = computed<WalletRow[]>(() =>
  (wallet.value?.entries ?? []).map((entry) => ({
    id: entry.id,
    reference: entry.order_reference,
    amount: amount(entry.amount),
    operation: OPERATION_COPY[entry.type] ? t(OPERATION_COPY[entry.type]!) : entry.type_label,
    date: formatDate(entry.created_at),
    note: entry.note,
  })),
)

let generation = 0

async function loadWallet(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const result = await fetchWallet(page.value)
    if (current === generation) {
      wallet.value = result
    }
  } catch (caught) {
    if (current === generation) {
      error.value = errorMessage(caught)
    }
  } finally {
    if (current === generation) {
      isLoading.value = false
    }
  }
}

async function loadWithdrawals(): Promise<void> {
  withdrawalsError.value = ''
  try {
    withdrawals.value = (await fetchWithdrawals()).withdrawals
  } catch (caught) {
    withdrawalsError.value = errorMessage(caught)
  }
}

onMounted(() => {
  void loadWallet()
  void loadWithdrawals()
})
watch(page, loadWallet)
/** Labels come back in the request's language only. */
watch(locale, () => {
  void loadWallet()
  void loadWithdrawals()
})

async function cancel(reference: string): Promise<void> {
  if (cancelling.value) {
    return
  }
  cancelling.value = reference
  withdrawalsError.value = ''
  try {
    const reply = await cancelWithdrawal(reference)
    withdrawals.value = withdrawals.value.map((item) =>
      item.reference === reference ? reply.data : item,
    )
    void loadWallet()
  } catch (caught) {
    withdrawalsError.value = errorMessage(caught)
    void loadWithdrawals()
  } finally {
    cancelling.value = null
  }
}

/** The receipt is streamed to its owner only: fetched with the token, opened in a new tab. */
async function openReceipt(withdrawal: Withdrawal): Promise<void> {
  opening.value = withdrawal.reference
  withdrawalsError.value = ''
  try {
    await openProtectedFile(async () => withdrawal.receipt_url)
  } catch (caught) {
    withdrawalsError.value = errorMessage(caught)
  } finally {
    opening.value = null
  }
}

/** "+2,000" / "-20": the sign tells credits from debits in the export. */
function formatSignedAmount(value: number): string {
  const formatted = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
  return `${value < 0 ? '-' : '+'}${formatted}`
}

/** Exports the movements of this page as a CSV file (opens in Excel). */
function downloadExcel(): void {
  const header = ['reference', 'amount', 'operation', 'date', 'note'].map((column) =>
    t(`wallet.columns.${column}`),
  )
  const lines = rows.value.map((row) => [
    row.reference ?? '',
    formatSignedAmount(row.amount),
    row.operation,
    row.date,
    row.note ?? t('wallet.noNote'),
  ])
  const csv = [header, ...lines]
    .map((line) => line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
    .join('\n')
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: 'wallet-transactions.csv',
  })
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <PageHero :title="t('wallet.title')" :breadcrumbs="breadcrumbs" />

  <div class="page-container mt-12 flex flex-col gap-12 xl:max-w-[1208px]">
    <p
      v-if="error"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>

    <section
      class="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3"
      :aria-label="t('wallet.balances')"
      :aria-busy="isLoading && !wallet"
    >
      <WalletBalanceCard
        :label="t('wallet.balance')"
        :amount="balance + reserved"
        :icon="WalletIcon"
      />
      <WalletBalanceCard
        :label="t('wallet.pendingBalance')"
        :amount="reserved"
        :icon="WalletRemoveIcon"
        icon-class="text-orange"
      >
        <InfoHint
          class="[&_button]:text-orange"
          :label="t('wallet.pendingInfoLabel')"
          :text="t('wallet.pendingInfo')"
        />
      </WalletBalanceCard>
      <WalletBalanceCard
        :label="t('wallet.withdrawableBalance')"
        :amount="balance"
        :icon="WalletDoneIcon"
        tone="success"
        class="md:col-span-2 lg:col-span-1"
      >
        <BaseButton
          size="sm"
          :to="{ name: 'wallet-withdraw' }"
          :disabled="balance <= 0 || reserved > 0"
          class="shrink-0"
        >
          {{ t('wallet.requestWithdraw') }}
        </BaseButton>
      </WalletBalanceCard>
    </section>

    <section
      v-if="withdrawals.length || withdrawalsError"
      class="flex flex-col gap-4"
      aria-labelledby="withdrawals-title"
    >
      <h2 id="withdrawals-title" class="text-h3 text-ink">{{ t('wallet.withdrawals.title') }}</h2>
      <p
        v-if="withdrawalsError"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ withdrawalsError }}
      </p>
      <WithdrawalRequests
        :withdrawals="withdrawals"
        :format-date="formatDateTime"
        :cancelling="cancelling"
        :opening="opening"
        @cancel="cancel"
        @receipt="openReceipt"
      />
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="transactions-title">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="transactions-title" class="text-h3 text-ink">{{ t('wallet.transactions') }}</h2>
        <BaseButton variant="soft" :disabled="!rows.length" @click="downloadExcel">
          <template #icon><DownloadIcon class="size-5" aria-hidden="true" /></template>
          {{ t('wallet.downloadExcel') }}
        </BaseButton>
      </div>

      <div
        class="flex flex-col items-center gap-6 rounded-3xl bg-white p-3 md:py-2 md:ps-4 md:pe-2 md:pb-6"
        :aria-busy="isLoading"
      >
        <p v-if="isLoading && !wallet" class="py-10 text-body-md text-secondary" role="status">
          {{ t('account.loading') }}
        </p>
        <WalletTransactionsTable v-else :transactions="rows" class="w-full" />
        <BasePagination v-if="totalPages > 1" v-model="page" :total="totalPages" />
      </div>
    </section>
  </div>
</template>
