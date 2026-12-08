<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import SecurityIcon from '@/assets/icons/security-check--stroke-rounded.svg'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { amount } from '@/services/api/types'
import { METHOD_COPY, type PaymentOption } from '@/services/api/payments'

import SummaryRow from './SummaryRow.vue'

/**
 * The step before an electronic payment or a bank transfer opens: what will be charged with this
 * method (its fee included), and where the trader goes next. No card details are ever typed here:
 * an electronic method continues on the provider's own page.
 */
const props = defineProps<{
  option: PaymentOption | null
  itemsTotal: string
  loading?: boolean
  error?: string
  /** The provider could not be reached (`502 provider_unavailable`): the button retries. */
  canRetry?: boolean
}>()
const emit = defineEmits<{ confirm: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const fees = computed(() =>
  props.option ? amount(props.option.fee) + amount(props.option.fee_vat) : 0,
)
const isTransfer = computed(() => props.option?.method === 'bank_transfer')
</script>

<template>
  <BaseModal
    v-model:open="open"
    :title="option ? t(METHOD_COPY[option.method]) : ''"
    :dismissible="!loading"
    panel-class="max-w-[584px] px-6 pt-16 pb-10 sm:px-10"
    title-class="mb-8 text-h3"
  >
    <div v-if="option" class="flex flex-col gap-6">
      <dl class="flex flex-col gap-4">
        <SummaryRow :label="t('shop.payment.confirm.itemsTotal')" :amount="amount(itemsTotal)" />
        <SummaryRow v-if="fees > 0" :label="t('shop.payment.confirm.fees')" :amount="fees" />
        <SummaryRow
          :label="t('shop.payment.confirm.total')"
          :amount="amount(option.total)"
          emphasis
        />
      </dl>
      <p class="flex items-start gap-2 rounded-xl bg-surface p-3 text-body-sm text-ink">
        <SecurityIcon class="size-5 shrink-0 text-primary" aria-hidden="true" />
        {{
          isTransfer ? t('shop.payment.confirm.bankNote') : t('shop.payment.confirm.redirectNote')
        }}
      </p>
      <p
        v-if="error"
        class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ error }}
      </p>
      <BaseButton block :loading="loading" @click="emit('confirm')">
        {{ canRetry ? t('shop.payment.confirm.retry') : t('shop.payment.confirm.continue') }}
      </BaseButton>
    </div>
  </BaseModal>
</template>
