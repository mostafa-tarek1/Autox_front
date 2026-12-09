<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import OrderNumberIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import { downloadInvoice } from '@/components/dashboard/finance/downloadInvoice'
import {
  invoiceRow,
  type SupplierInvoiceRow,
  type SupplierInvoiceStatus,
} from '@/components/dashboard/finance/financeRows'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import StatusChip, { type StatusTone } from '@/components/ui/StatusChip.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { formatDate } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import { fetchSupplierInvoice } from '@/services/api/supplier/invoices'

/**
 * One invoice (Figma "الفاتورة" 1319:14277; spec 025 §11): order number, total, status and date,
 * read from `GET supplier/invoices/{reference}`, so a reload or a shared link opens it too (`404`:
 * not found). «تحميل الفاتورة» opens it once issued: the accounting system's page in a new tab, or
 * the PDF the admin attached, read with the supplier's token.
 */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const errorMessage = useApiErrorMessage()

const invoice = ref<SupplierInvoiceRow | null>(null)
const isLoading = ref(true)
const error = ref('')
const isOpening = ref(false)

/** Read once mounted: the supplier's token is in the browser only. */
onMounted(async () => {
  try {
    invoice.value = invoiceRow(await fetchSupplierInvoice(props.id))
  } catch (caught) {
    if (!(caught instanceof ApiError && caught.status === 404)) {
      error.value = errorMessage(caught)
    }
  } finally {
    isLoading.value = false
  }
})

const STATUS_TONES: Record<SupplierInvoiceStatus, StatusTone> = {
  pending: 'pending',
  issued: 'success',
  failed: 'error',
}
const statusTone = computed<StatusTone>(() => STATUS_TONES[invoice.value?.status ?? 'pending'])
const externalUrl = computed(() =>
  invoice.value?.document?.kind === 'external' ? invoice.value.document.url : null,
)

/** An attached PDF is streamed to the supplier only: read with the token, opened in a new tab. */
async function openFile(): Promise<void> {
  if (!invoice.value?.document || isOpening.value) {
    return
  }
  isOpening.value = true
  error.value = ''
  try {
    await downloadInvoice(invoice.value.document)
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    isOpening.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader :back="{ name: 'dashboard-invoices' }" />
    <main id="main" class="page-container flex-1 pt-[34px] pb-[90px]">
      <p
        v-if="error"
        class="mb-4 flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
        role="alert"
      >
        <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
        {{ error }}
      </p>
      <p
        v-if="!invoice"
        class="grid min-h-[320px] place-items-center rounded-2xl bg-white p-8 text-center text-body-md text-secondary shadow-card"
        :role="isLoading ? 'status' : undefined"
      >
        {{ isLoading ? t('account.loading') : t('dashboard.finance.invoices.notFound') }}
      </p>
      <article
        v-else
        class="flex flex-col gap-6 rounded-2xl bg-white p-4 shadow-card sm:p-6"
        aria-labelledby="invoice-title"
      >
        <header class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 id="invoice-title" class="flex items-center gap-2 text-h3 text-ink">
            <OrderNumberIcon class="size-6 shrink-0 text-secondary" aria-hidden="true" />
            {{ t('dashboard.finance.invoices.detailsTitle') }}
          </h1>
          <BaseButton
            v-if="externalUrl"
            size="sm"
            :href="externalUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="self-start px-6! sm:self-auto"
          >
            {{ t('dashboard.finance.invoices.downloadInvoice') }}
            <span class="sr-only">({{ t('dashboard.finance.invoices.opensNewTab') }})</span>
          </BaseButton>
          <BaseButton
            v-else
            size="sm"
            :disabled="!invoice.document"
            :loading="isOpening"
            class="self-start px-6! sm:self-auto"
            @click="openFile"
          >
            {{ t('dashboard.finance.invoices.downloadInvoice') }}
            <span v-if="invoice.document" class="sr-only">
              ({{ t('dashboard.finance.invoices.opensNewTab') }})
            </span>
          </BaseButton>
        </header>

        <dl class="grid grid-cols-1 gap-4 rounded-xl bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div class="flex flex-col gap-1">
            <dt class="text-body-sm text-secondary">
              {{ t('dashboard.finance.invoices.columns.orderNumber') }}
            </dt>
            <dd class="text-h4 text-ink">
              <bdi dir="ltr">{{ invoice.orderNumber }}</bdi>
            </dd>
          </div>
          <div class="flex flex-col gap-1">
            <dt class="text-body-sm text-secondary">
              {{ t('dashboard.finance.invoices.columns.amount') }}
            </dt>
            <dd>
              <PriceTag :amount="invoice.amount" :grouping="false" class="text-h4 text-primary" />
            </dd>
          </div>
          <div class="flex flex-col items-start gap-1">
            <dt class="text-body-sm text-secondary">
              {{ t('dashboard.finance.invoices.status') }}
            </dt>
            <dd>
              <StatusChip :tone="statusTone">
                {{ t(`dashboard.finance.invoices.statuses.${invoice.status}`) }}
              </StatusChip>
            </dd>
          </div>
          <div class="flex flex-col gap-1">
            <dt class="text-body-sm text-secondary">
              {{ t('dashboard.finance.invoices.columns.date') }}
            </dt>
            <dd class="text-h4 text-ink tabular-nums">{{ formatDate(invoice.date) }}</dd>
          </div>
        </dl>
        <p v-if="!invoice.document" class="text-body-sm text-secondary">
          {{
            invoice.status === 'failed'
              ? t('dashboard.finance.invoices.failedHint')
              : t('dashboard.finance.invoices.notIssued')
          }}
        </p>
      </article>
    </main>
    <DashboardFooter />
  </div>
</template>
