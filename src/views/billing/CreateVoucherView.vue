<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import FileIcon from '@/assets/icons/file-02--stroke-rounded.svg'
import NoteIcon from '@/assets/icons/note-01--stroke-rounded.svg'
import UserIcon from '@/assets/icons/user--stroke-rounded.svg'
import InstallmentProviderPicker from '@/components/billing/InstallmentProviderPicker.vue'
import CheckboxField from '@/components/form/CheckboxField.vue'
import PageHero from '@/components/layout/PageHero.vue'
import StepCard from '@/components/billing/StepCard.vue'
import VoucherSuccessModal from '@/components/billing/VoucherSuccessModal.vue'
import PhoneField from '@/components/form/PhoneField.vue'
import TextField from '@/components/form/TextField.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import { amount as toAmount } from '@/services/api/types'
import {
  createVoucher,
  quoteVoucher,
  type InstallmentProvider,
  type VoucherQuote,
} from '@/services/api/vouchers'

/**
 * «انشاء قسيمة شراء» (spec 013 §2.2–2.3): the summary is the server's quote for the amount on the
 * chosen gateway (fee and what the customer pays), asked again once typing stops; creating sends
 * the customer the payment link.
 */
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const QUOTE_DELAY = 300

type Field = 'customerName' | 'phone' | 'note' | 'amount' | 'provider'

const form = reactive<{
  customerName: string
  phone: string
  note: string
  amount: string
  invoiceMatches: boolean
  provider: InstallmentProvider | null
  acceptedTerms: boolean
}>({
  customerName: '',
  phone: '',
  note: '',
  amount: '',
  invoiceMatches: false,
  provider: null,
  acceptedTerms: false,
})
const submitted = ref(false)
const isSubmitting = ref(false)
const showSuccess = ref(false)
const formError = ref('')
const serverErrors = ref<Partial<Record<Field, string>>>({})

const quote = ref<VoucherQuote | null>(null)
const quoteError = ref('')
let quoteTimer: ReturnType<typeof setTimeout> | undefined
let quoteRun = 0

/**
 * The amount as the API takes it: riyals, up to two decimals, above zero. A number input's
 * `v-model` gives a number once something is typed.
 */
const amountValue = computed(() => {
  const value = String(form.amount).trim()
  return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0 ? value : ''
})

watch(
  () => [form.provider, amountValue.value] as const,
  ([provider, value]) => {
    clearTimeout(quoteTimer)
    const run = ++quoteRun
    quote.value = null
    quoteError.value = ''
    if (!provider || !value) {
      return
    }
    quoteTimer = setTimeout(async () => {
      try {
        const answer = await quoteVoucher(provider, value)
        if (run === quoteRun) {
          quote.value = answer
        }
      } catch (caught) {
        if (run === quoteRun) {
          quoteError.value = errorMessage(caught)
        }
      }
    }, QUOTE_DELAY)
  },
)
onBeforeUnmount(() => clearTimeout(quoteTimer))

/** Outside the gateway's limits on what the customer pays: creating would be refused. */
const limitsError = computed(() => {
  const answer = quote.value
  if (!answer || answer.within_limits) {
    return ''
  }
  return t('billing.voucherForm.errors.limits', {
    min: answer.min ?? '—',
    max: answer.max ?? '—',
  })
})

const errors = computed<Partial<Record<Field | 'invoiceMatches' | 'acceptedTerms', string>>>(() => {
  const local = submitted.value
    ? {
        customerName: form.customerName.trim()
          ? undefined
          : t('billing.voucherForm.errors.customerName'),
        phone: /^5\d{8}$/.test(form.phone) ? undefined : t('billing.voucherForm.errors.phone'),
        amount: amountValue.value ? undefined : t('billing.voucherForm.errors.amount'),
        provider: form.provider ? undefined : t('billing.voucherForm.errors.provider'),
        // «معادلة الفاتورة» (spec 013): the trader confirms the amount, the fee and what the
        // customer pays before the link goes out (owner's decision, bug 21).
        invoiceMatches: form.invoiceMatches
          ? undefined
          : t('billing.voucherForm.errors.invoiceMatches'),
        acceptedTerms: form.acceptedTerms ? undefined : t('billing.voucherForm.errors.terms'),
      }
    : {}
  return {
    ...serverErrors.value,
    ...Object.fromEntries(Object.entries(local).filter(([, message]) => message)),
    ...(limitsError.value ? { amount: limitsError.value } : {}),
  }
})

/** "المبلغ / الرسوم / المبلغ النهائي" under the installment choice (Figma 490:7757). */
const summary = computed(() => {
  const answer = quote.value
  const value = answer ? toAmount(answer.amount) : Number(amountValue.value) || 0
  const fee = answer ? toAmount(answer.fee) : 0
  return [
    { key: 'amount', value },
    { key: 'fees', value: fee },
    { key: 'total', value: answer ? toAmount(answer.total) : value + fee },
  ] as const
})

const hasErrors = computed(() => Object.values(errors.value).some(Boolean))

const FIELDS: Record<string, Field> = {
  customer_name: 'customerName',
  customer_phone: 'phone',
  note: 'note',
  amount: 'amount',
  provider: 'provider',
}

async function submit(): Promise<void> {
  submitted.value = true
  serverErrors.value = {}
  formError.value = ''
  if (hasErrors.value || isSubmitting.value || !form.provider) {
    return
  }
  isSubmitting.value = true
  try {
    const reply = await createVoucher({
      provider: form.provider,
      amount: amountValue.value,
      customerName: form.customerName,
      customerPhone: form.phone,
      note: form.note,
    })
    // Cancelled before the link went out (spec 013 I-11): nothing reached the customer.
    if (reply.data.status === 'cancelled') {
      formError.value = reply.message
      return
    }
    showSuccess.value = true
  } catch (caught) {
    const found: Partial<Record<Field, string>> = {}
    if (caught instanceof ApiError) {
      for (const [field, key] of Object.entries(FIELDS)) {
        const message = caught.fieldErrors[field]?.[0]
        if (message) {
          found[key] = message
        }
      }
    }
    serverErrors.value = found
    formError.value = Object.keys(found).length ? '' : errorMessage(caught)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <PageHero
    :title="t('billing.createVoucher')"
    :breadcrumbs="[
      { label: t('nav.home'), to: { name: 'home' } },
      { label: t('billing.vouchers'), to: { name: 'vouchers' } },
    ]"
  />

  <div class="bg-surface py-8">
    <div
      class="page-container flex flex-col-reverse gap-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex flex-col gap-3">
        <h2 class="text-h1 text-ink">
          {{ t('billing.voucherForm.welcome') }}
        </h2>
        <p class="text-h3 text-secondary">{{ t('billing.voucherForm.intro') }}</p>
      </div>
      <BaseButton :to="{ name: 'voucher-transactions' }" class="w-fit">
        <template #icon><FileIcon class="size-5" aria-hidden="true" /></template>
        {{ t('billing.transactionsDetails') }}
      </BaseButton>
    </div>
  </div>

  <form class="page-container flex flex-col gap-6" novalidate @submit.prevent="submit">
    <StepCard
      :step="1"
      :title="t('billing.voucherForm.customerInfo')"
      title-id="voucher-customer"
      class="sm:pb-7"
    >
      <TextField
        v-model="form.customerName"
        :label="t('billing.voucherForm.customerName')"
        :placeholder="t('billing.voucherForm.customerNamePlaceholder')"
        sample-placeholder
        :icon="UserIcon"
        :error="errors.customerName"
        autocomplete="name"
        required
      />
      <PhoneField
        v-model="form.phone"
        :label="t('billing.voucherForm.phone')"
        :placeholder="t('billing.voucherForm.phone')"
        :error="errors.phone"
      />
      <TextField
        v-model="form.note"
        :label="t('billing.voucherForm.note')"
        :placeholder="t('billing.voucherForm.notePlaceholder')"
        sample-placeholder
        :icon="NoteIcon"
        :error="errors.note"
      />
    </StepCard>

    <StepCard
      :step="2"
      :title="t('billing.voucherForm.amountTitle')"
      title-id="voucher-amount"
      class="sm:pb-7"
    >
      <TextField
        v-model="form.amount"
        type="number"
        :label="t('billing.voucherForm.amountLabel')"
        placeholder="0"
        sample-placeholder
        :error="errors.amount"
        required
      />
      <CheckboxField v-model="form.invoiceMatches" :error="errors.invoiceMatches">{{
        t('billing.voucherForm.invoiceMatches')
      }}</CheckboxField>
      <hr class="my-[11px] border-line" />
      <InstallmentProviderPicker
        v-model="form.provider"
        :label="t('billing.voucherForm.installmentMethod')"
        :error="errors.provider"
      />
      <p v-if="quoteError" class="text-caption text-error" role="alert">{{ quoteError }}</p>
      <dl class="mt-[11px] flex flex-col items-start gap-4 rounded-xl bg-surface p-3">
        <div v-for="row in summary" :key="row.key" class="flex items-center gap-4">
          <dt class="min-w-[82px] text-body-md text-black">
            {{ t(`billing.voucherForm.summary.${row.key}`) }}
          </dt>
          <dd>
            <PriceTag
              :amount="row.value"
              :class="row.key === 'total' ? 'text-h4 text-primary' : 'text-body-md text-ink'"
            />
          </dd>
        </div>
      </dl>
    </StepCard>

    <StepCard :step="3" :title="t('billing.voucherForm.confirmation')" title-id="voucher-confirm">
      <CheckboxField
        v-model="form.acceptedTerms"
        :error="errors.acceptedTerms"
        class="min-h-7 justify-center"
      >
        <i18n-t keypath="billing.voucherForm.acceptTerms" tag="span" scope="global">
          <template #terms>
            <RouterLink
              to="/terms"
              class="font-semibold text-match underline underline-offset-2"
              target="_blank"
            >
              {{ t('billing.voucherForm.terms') }}
            </RouterLink>
          </template>
        </i18n-t>
      </CheckboxField>
    </StepCard>

    <p
      v-if="formError"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>
    <div class="flex justify-start">
      <BaseButton type="submit" class="w-full sm:w-[238px]" :loading="isSubmitting">
        {{ t('billing.voucherForm.submit') }}
      </BaseButton>
    </div>
  </form>

  <VoucherSuccessModal v-model:open="showSuccess" />
</template>
