<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DownloadIcon from '@/assets/icons/file-download--stroke-rounded.svg'
import TickIcon from '@/assets/icons/tick-02--solid-standard.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import WalletRemoveIcon from '@/assets/icons/wallet-remove-01--duotone-rounded.svg'
import InfoHint from '@/components/account/InfoHint.vue'
import BalanceCard from '@/components/dashboard/finance/BalanceCard.vue'
import {
  FINANCE_API_SORT,
  transactionRow,
  type FinanceSort,
} from '@/components/dashboard/finance/financeRows'
import FinanceSortMenu from '@/components/dashboard/finance/FinanceSortMenu.vue'
import TransactionsTable from '@/components/dashboard/finance/TransactionsTable.vue'
import WithdrawDrawer from '@/components/dashboard/finance/WithdrawDrawer.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { riyadhDay } from '@/composables/useDateTime'
import {
  fetchSupplierWallet,
  fetchSupplierWalletEntries,
  fetchSupplierWalletExport,
  type SupplierWallet,
  type SupplierWalletEntry,
} from '@/services/api/supplier/wallet'
import { amount, type PageMeta } from '@/services/api/types'

/**
 * Supplier balance & transactions (Figma 799:8040; spec 012 §2, 025 §10). The total is what the
 * supplier is owed: the restricted dues (the «رصيد معلق», items still in their delivery and return
 * window) and the available balance, as the API adds them up. The movements are its ledger, 20 per
 * page, newest first; the sort menu asks the API for another order from page 1, and «تحميل Excel»
 * downloads the server's CSV of the whole ledger. A held wallet (C-190) or one without an approved
 * bank account cannot withdraw, and says why.
 */
const { t, locale } = useI18n()
const errorMessage = useApiErrorMessage()

const wallet = ref<SupplierWallet | null>(null)
const entries = ref<SupplierWalletEntry[]>([])
const meta = ref<PageMeta | null>(null)
const sort = ref<FinanceSort | null>(null)
const page = ref(1)
const isLoading = ref(true)
const error = ref('')
const isExporting = ref(false)
const isWithdrawOpen = ref(false)
const isWithdrawSent = ref(false)

const total = computed(() => amount(wallet.value?.total))
const restricted = computed(() => amount(wallet.value?.restricted))
const available = computed(() => amount(wallet.value?.available))
const withdrawable = computed(() => amount(wallet.value?.withdrawable))
const minimum = computed(() => amount(wallet.value?.min_withdrawal))
const held = computed(() => wallet.value?.withdrawals_held ?? null)
/** Money is there, but no approved bank account to send it to. */
const needsAccount = computed(
  () => wallet.value !== null && !wallet.value.has_approved_iban && available.value > 0,
)
const totalPages = computed(() => Math.max(1, meta.value?.last_page ?? 1))
const rows = computed(() => entries.value.map(transactionRow))

async function loadWallet(): Promise<void> {
  try {
    wallet.value = await fetchSupplierWallet()
  } catch (caught) {
    error.value = errorMessage(caught)
  }
}

let generation = 0

async function loadEntries(): Promise<void> {
  const current = ++generation
  isLoading.value = true
  try {
    const result = await fetchSupplierWalletEntries(page.value, {
      sort: sort.value ? FINANCE_API_SORT[sort.value] : undefined,
    })
    if (current === generation) {
      entries.value = result.entries
      meta.value = result.meta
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

onMounted(() => {
  void loadWallet()
  void loadEntries()
})
watch(page, loadEntries)
/** Labels come back in the request's language only. */
watch(locale, loadEntries)

/** Reads the ledger again from its first page. */
function reloadFromFirstPage(): void {
  if (page.value === 1) {
    void loadEntries()
  } else {
    page.value = 1
  }
}

/** The API orders the whole ledger: another order starts again from page 1. */
watch(sort, reloadFromFirstPage)

/** The request is pending: its amount left the available balance, so both are read again. */
function onWithdrawSubmitted(): void {
  isWithdrawSent.value = true
  error.value = ''
  void loadWallet()
  reloadFromFirstPage()
}

/** The server's CSV of the whole ledger, newest first (it takes no order nor page). */
async function downloadExcel(): Promise<void> {
  if (isExporting.value) {
    return
  }
  isExporting.value = true
  error.value = ''
  try {
    const url = URL.createObjectURL(await fetchSupplierWalletExport())
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `supplier_wallet_${riyadhDay().replaceAll('-', '')}.csv`,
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
  <div class="flex flex-col gap-8">
    <p
      v-if="error"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ error }}
    </p>
    <p
      v-if="held || needsAccount"
      class="flex items-center gap-2 rounded-xl bg-orange/10 p-3 text-body-md text-ink"
      role="status"
    >
      <AlertIcon class="size-5 shrink-0 text-orange" aria-hidden="true" />
      {{
        held
          ? held.reason
            ? t('dashboard.finance.balance.heldWithReason', { reason: held.reason })
            : t('dashboard.finance.balance.held')
          : t('dashboard.finance.balance.needsAccount')
      }}
    </p>

    <!-- Figma 799:8040 (Nov 2026): total, pending, then the withdrawable balance with its button. -->
    <section
      class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 xl:gap-6"
      :aria-label="t('dashboard.finance.balance.label')"
      :aria-busy="!wallet || undefined"
    >
      <BalanceCard
        :label="t('dashboard.finance.balance.total')"
        :amount="wallet ? total : null"
        :icon="WalletDoneIcon"
      />
      <BalanceCard
        :label="t('dashboard.finance.balance.pending')"
        :amount="wallet ? restricted : null"
        :icon="WalletRemoveIcon"
        icon-class="text-orange"
      >
        <template #aside>
          <InfoHint
            class="[&_button]:text-orange"
            :text="t('dashboard.finance.balance.pendingHint')"
            :label="t('dashboard.finance.balance.pendingHintLabel')"
          />
        </template>
      </BalanceCard>
      <BalanceCard
        :label="t('dashboard.finance.balance.withdrawable')"
        :amount="wallet ? withdrawable : null"
        :icon="WalletDoneIcon"
        class="md:col-span-2 xl:col-span-1"
      >
        <template #aside>
          <BaseButton :disabled="withdrawable <= 0 || held !== null" @click="isWithdrawOpen = true">
            {{ t('dashboard.finance.balance.withdraw') }}
          </BaseButton>
        </template>
      </BalanceCard>
    </section>

    <section class="flex flex-col items-center gap-4" aria-labelledby="transactions-title">
      <div class="flex w-full flex-wrap items-center justify-between gap-4 sm:gap-6">
        <h2 id="transactions-title" class="flex-1 text-h3 text-ink">
          {{ t('dashboard.finance.transactions') }}
        </h2>
        <BaseButton
          variant="soft"
          class="order-last sm:order-none"
          :disabled="!rows.length"
          :loading="isExporting"
          @click="downloadExcel"
        >
          <template #icon><DownloadIcon class="size-5" aria-hidden="true" /></template>
          {{ t('dashboard.finance.downloadExcel') }}
        </BaseButton>
        <FinanceSortMenu v-model="sort" class="w-full sm:w-auto" />
      </div>

      <p
        v-if="isLoading && !meta"
        class="w-full rounded-2xl bg-white py-10 text-center text-body-md text-secondary"
        role="status"
      >
        {{ t('account.loading') }}
      </p>
      <TransactionsTable v-else :transactions="rows" class="w-full" :aria-busy="isLoading" />
      <BasePagination v-model="page" :total="totalPages" />
    </section>
  </div>

  <WithdrawDrawer
    v-model:open="isWithdrawOpen"
    :withdrawable="withdrawable"
    :minimum="minimum"
    @submitted="onWithdrawSubmitted"
  />

  <BaseModal
    v-model:open="isWithdrawSent"
    tone="surface"
    panel-class="max-w-[320px] rounded-2xl px-6 py-12"
  >
    <div class="flex flex-col items-center gap-2 text-center">
      <span class="grid size-10 place-items-center rounded-full bg-accent text-primary">
        <TickIcon class="size-8" aria-hidden="true" />
      </span>
      <p class="text-h4 text-secondary" role="status">
        {{ t('dashboard.finance.balance.withdrawSent') }}
      </p>
    </div>
  </BaseModal>
</template>
