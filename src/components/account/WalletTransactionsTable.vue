<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import StatusChip, { type StatusTone } from '@/components/ui/StatusChip.vue'

import SignedAmount from './SignedAmount.vue'

/** One wallet movement as the table shows it (`GET wallet` entries). */
export interface WalletRow {
  id: number
  /** The order it belongs to, when there is one. */
  reference: string | null
  /** Signed: positive credits the wallet. */
  amount: number
  /** The server's label for the movement («استرداد مرتجع», «سحب»…). */
  operation: string
  date: string
  note: string | null
  status: { tone: StatusTone; text: string }
}

defineProps<{ transactions: WalletRow[] }>()
const { t } = useI18n()

const columns = ['reference', 'amount', 'operation', 'date', 'note', 'status'] as const
</script>

<template>
  <div>
    <!-- Phones: one card per transaction. -->
    <!-- Cards until xl (two per row from md): the table's columns need the 1200px page. -->
    <ul class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
      <li
        v-if="!transactions.length"
        class="py-10 text-center text-body-md text-secondary md:col-span-2"
      >
        {{ t('wallet.empty') }}
      </li>
      <li
        v-for="transaction in transactions"
        :key="transaction.id"
        class="flex flex-col gap-3 rounded-2xl border border-line p-4"
      >
        <div class="flex items-center justify-between gap-2">
          <span dir="ltr" class="text-body-md text-secondary">{{
            transaction.reference ?? t('wallet.noReference')
          }}</span>
          <StatusChip :tone="transaction.status.tone" :with-icon="false">{{
            transaction.status.text
          }}</StatusChip>
        </div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
          <dt class="text-secondary">{{ t('wallet.columns.amount') }}</dt>
          <dd><SignedAmount :amount="transaction.amount" /></dd>
          <dt class="text-secondary">{{ t('wallet.columns.operation') }}</dt>
          <dd class="text-ink">{{ transaction.operation }}</dd>
          <dt class="text-secondary">{{ t('wallet.columns.date') }}</dt>
          <dd class="text-ink tabular-nums">{{ transaction.date }}</dd>
          <dt class="text-secondary">{{ t('wallet.columns.note') }}</dt>
          <dd class="text-ink">
            {{ transaction.note ?? t('wallet.noNote') }}
          </dd>
        </dl>
      </li>
    </ul>

    <div class="hidden overflow-x-auto xl:block">
      <table class="w-full min-w-[880px] table-fixed border-separate border-spacing-0 text-start">
        <thead>
          <tr>
            <th
              v-for="(column, index) in columns"
              :key="column"
              scope="col"
              class="h-[60px] border-b-4 border-transparent bg-surface bg-clip-padding text-start text-body-md font-normal text-ink"
              :class="[
                index === 0 && 'w-[129px] rounded-s-2xl ps-6',
                index === columns.length - 1 && 'rounded-e-2xl',
                index > 0 && index < columns.length - 1 && 'w-[195px]',
                index > 0 && 'ps-6',
              ]"
            >
              {{ t(`wallet.columns.${column}`) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!transactions.length">
            <td :colspan="columns.length" class="py-10 text-center text-body-md text-secondary">
              {{ t('wallet.empty') }}
            </td>
          </tr>
          <tr
            v-for="transaction in transactions"
            :key="transaction.id"
            class="[&>td]:border-b [&>td]:border-line/60 [&>td+td]:ps-6"
          >
            <td class="h-16 ps-6 text-body-md text-secondary">
              <span dir="ltr">{{ transaction.reference ?? t('wallet.noReference') }}</span>
            </td>
            <td><SignedAmount :amount="transaction.amount" /></td>
            <td class="text-body-md text-secondary">{{ transaction.operation }}</td>
            <td class="text-body-md text-secondary tabular-nums">{{ transaction.date }}</td>
            <td class="text-body-md text-secondary">
              {{ transaction.note ?? t('wallet.noNote') }}
            </td>
            <td>
              <StatusChip :tone="transaction.status.tone" :with-icon="false">{{
                transaction.status.text
              }}</StatusChip>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
