<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import OrderNumberIcon from '@/assets/icons/building-03--stroke-rounded.svg'
import PaymentIcon from '@/assets/icons/payment-02--stroke-rounded.svg'
import { downloadInvoice } from '@/components/dashboard/finance/downloadInvoice'
import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import OrderMeta from '@/components/orders/OrderMeta.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { supplierInvoices } from '@/mocks/dashboard-finance'

/**
 * One invoice (Figma "الفاتورة" 1319:14277): order number, total, download, and the invoice itself.
 * The design's invoice is an illustration only, so the document area stays a placeholder until the
 * API serves the real invoice.
 */
const props = defineProps<{ id: string }>()
const { t } = useI18n()

const invoice = computed(() => supplierInvoices.find((entry) => entry.id === props.id))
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
        class="flex flex-col gap-6 rounded-2xl bg-white px-4 pt-4 pb-6 shadow-card"
        :aria-label="t('dashboard.finance.invoices.detailsTitle')"
      >
        <div
          class="flex flex-col gap-3 rounded-lg bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
            <OrderMeta :icon="OrderNumberIcon" :label="t('dashboard.finance.invoices.orderNumber')">
              <bdi dir="ltr">{{ invoice.orderNumber }}</bdi>
            </OrderMeta>
            <span class="inline-flex items-center gap-1 text-body-sm whitespace-nowrap">
              <PaymentIcon class="size-4 text-primary" aria-hidden="true" />
              <span class="text-secondary">{{ t('orders.meta.total') }}</span>
              <PriceTag :amount="invoice.amount" :grouping="false" class="text-h4 text-primary" />
            </span>
          </div>
          <BaseButton
            size="sm"
            class="self-start px-6! sm:self-auto"
            @click="downloadInvoice(invoice, t)"
          >
            {{ t('dashboard.finance.invoices.downloadInvoice') }}
          </BaseButton>
        </div>
        <div class="p-0 sm:p-6">
          <div
            class="aspect-[1120/1497] w-full border border-line bg-placeholder/25"
            role="img"
            :aria-label="t('dashboard.finance.invoices.preview')"
          />
        </div>
      </article>
    </main>
    <DashboardFooter />
  </div>
</template>
