<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import WalletIcon from '@/assets/icons/wallet-02--duotone-rounded.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import WalletRemoveIcon from '@/assets/icons/wallet-remove-01--duotone-rounded.svg'
import DateFilterField from '@/components/account/DateFilterField.vue'
import InfoHint from '@/components/account/InfoHint.vue'
import WalletBalanceCard from '@/components/account/WalletBalanceCard.vue'
import WalletTransactionsTable, {
  type WalletRow,
} from '@/components/account/WalletTransactionsTable.vue'
import WithdrawalRequests from '@/components/account/WithdrawalRequests.vue'
import PageHero from '@/components/layout/PageHero.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { riyadhDay, useDateTime } from '@/composables/useDateTime'
import { openProtectedFile } from '@/composables/useProtectedFile'
import { amount } from '@/services/api/types'
import {
  cancelWithdrawal,
  fetchWallet,
  fetchWalletExport,
  fetchWithdrawals,
  type Wallet,
  type WalletEntry,
  type Withdrawal,
} from '@/services/api/wallet'

/**
 * «المحفظة» (Figma 588:12932, specs 009 §6 and 012 §1): the balance with what a pending withdrawal
 * holds, the movements (20 per page, newest first, between two days if asked, spec 023 §14), and
 * the withdrawal requests with their status. A pending request can be cancelled once the trader
 * confirms it (decision 4): its amount returns to the balance. «تحميل اكسيل» downloads the server's
 * CSV of the same period.
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()
const { formatDate, formatDateTime } = useDateTime()

const wallet = ref<Wallet | null>(null)
const page = ref(1)
/** Riyadh days (`Y-m-d`), both included. */
const startDate = ref('')
const endDate = ref('')
const isExporting = ref(false)
const isLoading = ref(true)
const error = ref('')

const withdrawals = ref<Withdrawal[]>([])
const withdrawalsError = ref('')
const cancelling = ref<string | null>(null)
/** The request whose «إلغاء الطلب» was pressed: nothing is cancelled before the trader confirms. */
const cancelTarget = ref<string | null>(null)
const cancelError = ref('')
const isCancelOpen = computed({
  get: () => cancelTarget.value !== null,
  set: (open) => {
    if (!open && !cancelling.value) {
      cancelTarget.value = null
    }
  },
})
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

/**
 * The design's status column: a withdrawal's request as it stands («قيد المراجعة», «مقبولة»,
 * «مرفوضة», or the API's word for a cancelled one); any other movement went through: «مقبولة».
 */
function entryStatus(entry: WalletEntry): WalletRow['status'] {
  switch (entry.status?.value) {
    case 'pending':
      return { tone: 'pending', text: t('wallet.statuses.pending') }
    case 'rejected':
      return { tone: 'error', text: t('wallet.statuses.rejected') }
    case 'cancelled':
      return { tone: 'error', text: entry.status.label }
    default:
      return { tone: 'success', text: t('wallet.statuses.accepted') }
  }
}

const rows = computed<WalletRow[]>(() =>
  (wallet.value?.entries ?? []).map((entry) => ({
    id: entry.id,
    reference: entry.order_reference,
    amount: amount(entry.amount),
    operation: OPERATION_COPY[entry.type] ? t(OPERATION_COPY[entry.type]!) : entry.type_label,
    date: formatDate(entry.created_at),
    note: entry.note,
    status: entryStatus(entry),
  })),
)

const period = computed(() => ({ from: startDate.value, to: endDate.value }))
/** Set once mounted: a pre-rendered page would keep the build day as the limit. */
const today = ref<string>()

let generation = 0

async function loadWallet(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  error.value = ''
  try {
    const result = await fetchWallet(page.value, period.value)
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
  today.value = riyadhDay()
  void loadWallet()
  void loadWithdrawals()
})
watch(page, loadWallet)
/** Another period starts from its first page. */
watch([startDate, endDate], () => {
  if (page.value === 1) {
    void loadWallet()
  } else {
    page.value = 1
  }
})
/** Labels come back in the request's language only. */
watch(locale, () => {
  void loadWallet()
  void loadWithdrawals()
})

function askCancel(reference: string): void {
  cancelError.value = ''
  cancelTarget.value = reference
}

/**
 * Closes on success. A refusal (`409 withdrawal_not_pending` once the admin decided) stays in the
 * dialog with the API's message, and the requests are read again.
 */
async function confirmCancel(): Promise<void> {
  const reference = cancelTarget.value
  if (!reference || cancelling.value) {
    return
  }
  cancelling.value = reference
  cancelError.value = ''
  withdrawalsError.value = ''
  try {
    const reply = await cancelWithdrawal(reference)
    withdrawals.value = withdrawals.value.map((item) =>
      item.reference === reference ? reply.data : item,
    )
    cancelTarget.value = null
    void loadWallet()
  } catch (caught) {
    cancelError.value = errorMessage(caught)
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

/** The server's CSV of the period (every movement in it, not this page only). */
async function downloadExcel(): Promise<void> {
  if (isExporting.value) {
    return
  }
  isExporting.value = true
  error.value = ''
  try {
    const url = URL.createObjectURL(await fetchWalletExport(period.value))
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `wallet_${riyadhDay().replaceAll('-', '')}.csv`,
    })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    isExporting.value = false
  }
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
        @cancel="askCancel"
        @receipt="openReceipt"
      />
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="transactions-title">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="transactions-title" class="text-h3 text-ink">{{ t('wallet.transactions') }}</h2>
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
          <DateFilterField
            v-model="startDate"
            :placeholder="t('wallet.startDate')"
            :max="endDate || today"
          />
          <DateFilterField
            v-model="endDate"
            :placeholder="t('wallet.endDate')"
            :min="startDate || undefined"
            :max="today"
          />
          <BaseButton
            variant="soft"
            :disabled="!wallet?.meta.total"
            :loading="isExporting"
            @click="downloadExcel"
          >
            <template #icon><DownloadIcon class="size-5" aria-hidden="true" /></template>
            {{ t('wallet.downloadExcel') }}
          </BaseButton>
        </div>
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

  <ConfirmDialog
    v-model:open="isCancelOpen"
    :title="t('wallet.withdrawals.cancelConfirm.title')"
    :hint="t('wallet.withdrawals.cancelConfirm.hint')"
    :confirm-label="t('wallet.withdrawals.cancelConfirm.yes')"
    :cancel-label="t('wallet.withdrawals.cancelConfirm.no')"
    :loading="cancelling !== null"
    :error="cancelError"
    @confirm="confirmCancel"
  />
</template>
