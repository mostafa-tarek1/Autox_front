<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import StatusChip, { type StatusTone } from '@/components/ui/StatusChip.vue'
import { amount } from '@/services/api/types'
import type { Withdrawal, WithdrawalStatus } from '@/services/api/wallet'

/**
 * The trader's withdrawal requests (spec 012 §1): amount, the account it goes to (masked), status,
 * the admin's reason for a rejection, the transfer receipt once executed, and «إلغاء» while it is
 * still pending (the amount returns to the balance).
 */
defineProps<{
  withdrawals: Withdrawal[]
  formatDate: (value: string | null | undefined) => string
  cancelling?: string | null
  opening?: string | null
}>()
const emit = defineEmits<{ cancel: [reference: string]; receipt: [withdrawal: Withdrawal] }>()
const { t } = useI18n()

const TONES: Record<WithdrawalStatus, StatusTone> = {
  pending: 'pending',
  executed: 'success',
  rejected: 'error',
  cancelled: 'error',
}
</script>

<template>
  <ul class="flex flex-col gap-3">
    <li
      v-for="withdrawal in withdrawals"
      :key="withdrawal.reference"
      class="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
          <StatusChip :tone="TONES[withdrawal.status.value] ?? 'pending'" :with-icon="false">
            {{ withdrawal.status.label }}
          </StatusChip>
          <PriceTag
            :amount="amount(withdrawal.amount)"
            class="text-h4 text-ink [&_svg]:text-secondary"
          />
          <span class="text-body-sm text-secondary tabular-nums">
            {{ formatDate(withdrawal.created_at) }}
          </span>
        </div>
        <div class="flex flex-wrap gap-3">
          <BaseButton
            v-if="withdrawal.receipt_url"
            variant="soft"
            size="sm"
            :loading="opening === withdrawal.reference"
            @click="emit('receipt', withdrawal)"
          >
            <template #icon><FileIcon class="size-4" aria-hidden="true" /></template>
            {{ t('wallet.withdrawals.receipt') }}
          </BaseButton>
          <BaseButton
            v-if="withdrawal.can_cancel"
            variant="soft"
            size="sm"
            class="text-error!"
            :loading="cancelling === withdrawal.reference"
            @click="emit('cancel', withdrawal.reference)"
          >
            {{ t('wallet.withdrawals.cancel') }}
          </BaseButton>
        </div>
      </div>
      <p class="text-body-sm text-secondary">
        {{ withdrawal.payout_account.bank_name ?? '' }}
        <bdi dir="ltr" class="tabular-nums">{{ withdrawal.payout_account.iban_masked }}</bdi>
        · {{ withdrawal.payout_account.account_holder }}
      </p>
      <p
        v-if="withdrawal.status.value === 'rejected' && withdrawal.decision_reason"
        class="text-body-sm text-ink"
      >
        {{ t('wallet.withdrawals.reason', { reason: withdrawal.decision_reason }) }}
      </p>
      <p v-if="withdrawal.transfer_reference" class="text-body-sm text-secondary">
        {{ t('wallet.withdrawals.transferReference') }}
        <bdi dir="ltr" class="text-ink">{{ withdrawal.transfer_reference }}</bdi>
      </p>
    </li>
  </ul>
</template>
