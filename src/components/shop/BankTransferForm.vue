<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'
import BankIcon from '@/assets/icons/bank--duotone-rounded.svg'
import OrderNumberIcon from '@/assets/icons/border-full--stroke-rounded.svg'
import CalendarIcon from '@/assets/icons/calendar-02--stroke-rounded.svg'
import InfoIcon from '@/assets/icons/information-circle--duotone-rounded.svg'
import FileDropzone from '@/components/form/FileDropzone.vue'
import TextField from '@/components/form/TextField.vue'
import OrderMeta from '@/components/orders/OrderMeta.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { riyadhDay } from '@/composables/useDateTime'
import type { ReceiptUpload, TransferBank } from '@/services/api/payments'

import { bankLogo } from './bankLogos'
import CopyableValue from './CopyableValue.vue'

/**
 * Bank transfer instructions + receipt upload (Figma 675:17401, spec 009 §5): the amount and the
 * deadline on top, AutoX's bank account and the payment code the trader writes in the transfer
 * note, then the transfer's bank reference, its day and the receipt, all three asked for as in
 * the design (the API keeps the first two next to the receipt, spec 023 §9).
 */
const props = defineProps<{
  bank: TransferBank
  amount: number
  paymentReference: string
  orderNumber?: string
  /** Already formatted for display. */
  payBefore?: string
  submitting?: boolean
  /** The server's answer to the last upload (wrong type, too big, deadline passed…). */
  error?: string
  /** The server's messages on `transfer_reference` and `transferred_on`. */
  fieldErrors?: Record<string, string[]>
}>()
const emit = defineEmits<{ submit: [upload: ReceiptUpload] }>()
const { t, tm, rt } = useI18n()

/** The bank's logo, as in the design, when its code is one we have; a bank icon otherwise. */
const logo = computed(() => bankLogo(props.bank.bank_code))
const form = reactive({ reference: '', date: '', receipt: null as File | null })
const showErrors = ref(false)
/** Shown as a placeholder text field until focused, like the design's «التاريخ» select. */
const isDateFocused = ref(false)
/**
 * The latest transfer day: today in Riyadh, as the API checks it. Set once mounted, so a
 * pre-rendered page does not keep the build day as the limit.
 */
const today = ref<string>()
onMounted(() => (today.value = riyadhDay()))

const referenceError = computed(
  () =>
    props.fieldErrors?.transfer_reference?.[0] ??
    (showErrors.value && !form.reference.trim() ? t('shop.bankTransfer.required') : undefined),
)
const dateError = computed(
  () =>
    props.fieldErrors?.transferred_on?.[0] ??
    (showErrors.value && !form.date ? t('shop.bankTransfer.required') : undefined),
)
const instructions = computed(() =>
  (tm('shop.bankTransfer.instructions') as unknown as string[]).map((line) => rt(line)),
)

function submit(): void {
  if (!form.reference.trim() || !form.date || !form.receipt) {
    showErrors.value = true
    return
  }
  emit('submit', {
    file: form.receipt,
    transferReference: form.reference.trim(),
    transferredOn: form.date,
  })
}
</script>

<template>
  <section class="rounded-2xl bg-white" aria-labelledby="bank-transfer-title">
    <header class="flex flex-col items-start gap-2 border-b border-line p-6">
      <h2 id="bank-transfer-title" class="text-h3 text-black">
        {{ t('shop.bankTransfer.title') }}
      </h2>
      <p class="text-body-md text-secondary">{{ t('shop.bankTransfer.subtitle') }}</p>
    </header>

    <form class="flex flex-col gap-4 p-6" novalidate @submit.prevent="submit">
      <div
        class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg bg-surface p-2"
      >
        <span class="flex items-center gap-6">
          <span class="text-body-md text-secondary">{{ t('shop.bankTransfer.amount') }}</span>
          <PriceTag :amount="props.amount" size="lg" tone="primary" />
        </span>
        <span class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <OrderMeta
            v-if="orderNumber"
            :icon="OrderNumberIcon"
            :label="t('orders.meta.orderNumber')"
          >
            <bdi dir="ltr">{{ orderNumber }}</bdi>
          </OrderMeta>
          <OrderMeta
            v-if="payBefore"
            :icon="CalendarIcon"
            :label="t('shop.bankTransfer.payBefore')"
          >
            {{ payBefore }}
          </OrderMeta>
        </span>
      </div>

      <h3 class="text-h4 text-ink">{{ t('shop.bankTransfer.accountDetails') }}</h3>
      <div class="flex flex-col gap-8 rounded-xl border border-line bg-white px-6 py-4">
        <dl class="flex flex-col divide-y divide-line">
          <div class="flex items-center gap-4 pb-4">
            <span
              v-if="logo"
              class="grid h-14 w-32 shrink-0 place-items-center rounded-xl bg-white p-2"
            >
              <img
                :src="logo"
                :alt="bank.bank_name"
                width="112"
                height="40"
                class="h-10 w-28 object-contain"
              />
            </span>
            <span
              v-else
              class="grid size-14 shrink-0 place-items-center rounded-xl bg-surface p-2 text-primary"
            >
              <BankIcon class="size-8" aria-hidden="true" />
            </span>
            <div class="flex flex-col items-start gap-1">
              <dt class="text-body-md text-secondary">{{ t('shop.bankTransfer.bankName') }}</dt>
              <dd class="text-h4 text-ink">{{ bank.bank_name }}</dd>
            </div>
          </div>
          <CopyableValue :label="t('shop.bankTransfer.beneficiary')" :value="bank.account_name" />
          <CopyableValue :label="t('shop.bankTransfer.iban')" :value="bank.iban" ltr />
          <CopyableValue
            :label="t('shop.bankTransfer.paymentReference')"
            :value="paymentReference"
            ltr
          />
        </dl>

        <!-- pb 11px: the design clips the instructions text box 5px under its last line. -->
        <aside
          class="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface px-6 pt-4 pb-[11px]"
        >
          <h4 class="flex items-center gap-2 text-h4 text-ink">
            <InfoIcon class="size-6 text-orange" aria-hidden="true" />
            {{ t('shop.bankTransfer.instructionsTitle') }}
          </h4>
          <ul class="text-body-sm text-muted">
            <li v-for="line in instructions" :key="line" class="before:content-['•_']">
              {{ line }}
            </li>
          </ul>
        </aside>
      </div>

      <h3 class="text-h4 text-ink">{{ t('shop.bankTransfer.confirmTitle') }}</h3>
      <div class="flex flex-col gap-4 rounded-xl border border-line bg-white px-6 py-4">
        <TextField
          v-model="form.reference"
          :label="t('shop.bankTransfer.reference')"
          :placeholder="t('shop.bankTransfer.referencePlaceholder')"
          dir="ltr"
          :maxlength="64"
          :error="referenceError"
        />
        <label class="flex flex-col gap-2">
          <span class="text-body-sm text-ink">{{ t('shop.bankTransfer.date') }}</span>
          <span
            class="relative flex h-12 items-center rounded-xl border bg-white px-4 focus-within:border-accent"
            :class="dateError ? 'border-error' : 'border-line'"
          >
            <input
              v-model="form.date"
              :type="isDateFocused || form.date ? 'date' : 'text'"
              :max="today"
              :placeholder="t('shop.bankTransfer.datePlaceholder')"
              :aria-invalid="dateError ? true : undefined"
              :aria-describedby="dateError ? 'transfer-date-error' : undefined"
              class="min-w-0 flex-1 bg-transparent pe-6 text-label text-ink outline-none placeholder:text-secondary/50"
              @focus="isDateFocused = true"
              @blur="isDateFocused = false"
            />
            <ArrowDownIcon
              v-if="!isDateFocused && !form.date"
              class="pointer-events-none absolute end-4 size-4 text-secondary"
              aria-hidden="true"
            />
          </span>
          <span v-if="dateError" id="transfer-date-error" class="text-caption text-error">{{
            dateError
          }}</span>
        </label>
        <FileDropzone
          v-model="form.receipt"
          :label="t('shop.bankTransfer.receipt')"
          :title="t('shop.bankTransfer.receiptUpload')"
          :hint="t('form.allowedFiles')"
          :error="showErrors && !form.receipt ? t('shop.bankTransfer.required') : undefined"
          required
        />
        <p
          v-if="error"
          class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
          role="alert"
        >
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ error }}
        </p>
      </div>

      <BaseButton type="submit" block :loading="submitting">
        {{ t('shop.bankTransfer.submit') }}
      </BaseButton>
    </form>
  </section>
</template>
