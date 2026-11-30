<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import OrderNumberIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import StatusChip, { type StatusTone } from '@/components/ui/StatusChip.vue'
import { formatFinanceDate, supplierInvoices } from '@/mocks/dashboard-finance'

/**
 * One invoice (Figma "الفاتورة" 1319:14277): order number, total, status and date. The invoice
 * itself lives on the accounting system: «تحميل» opens its page there in a new tab (once issued).
 */
const props = defineProps<{ id: string }>()
const { t } = useI18n()

const invoice = computed(() => supplierInvoices.find((entry) => entry.id === props.id))
const statusTone = computed<StatusTone>(() => {
  const status = invoice.value?.status
  return status === 'issued' ? 'success' : status === 'failed' ? 'error' : 'pending'
})
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader :back="{ name: 'dashboard-invoices' }" />
    <main id="main" class="page-container flex-1 pt-[34px] pb-[90px]">
      <p
        v-if="!invoice"
        class="grid min-h-[320px] place-items-center rounded-2xl bg-white p-8 text-center text-body-md text-secondary shadow-card"
      >
        {{ t('dashboard.finance.invoices.notFound') }}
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
            v-if="invoice.url"
            size="sm"
            :href="invoice.url"
            target="_blank"
            rel="noopener noreferrer"
            class="self-start px-6! sm:self-auto"
          >
            {{ t('dashboard.finance.invoices.downloadInvoice') }}
            <span class="sr-only">({{ t('dashboard.finance.invoices.opensNewTab') }})</span>
          </BaseButton>
          <BaseButton v-else size="sm" disabled class="self-start px-6! sm:self-auto">
            {{ t('dashboard.finance.invoices.downloadInvoice') }}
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
            <dd class="text-h4 text-ink tabular-nums">{{ formatFinanceDate(invoice.date) }}</dd>
          </div>
        </dl>
        <p v-if="!invoice.url" class="text-body-sm text-secondary">
          {{ t('dashboard.finance.invoices.notIssued') }}
        </p>
      </article>
    </main>
    <DashboardFooter />
  </div>
</template>
