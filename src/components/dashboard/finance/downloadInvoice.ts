import type { Composer } from 'vue-i18n'

import { formatFinanceDate, type SupplierInvoice } from '@/mocks/dashboard-finance'

/** Mock download until the API serves the invoice PDF: a small text summary of the invoice. */
export function downloadInvoice(invoice: SupplierInvoice, t: Composer['t']): void {
  const text = [
    `${t('dashboard.finance.invoices.columns.orderNumber')}: ${invoice.orderNumber}`,
    `${t('dashboard.finance.invoices.columns.customer')}: ${invoice.customer}`,
    `${t('dashboard.finance.invoices.columns.date')}: ${formatFinanceDate(invoice.date)}`,
    `${t('dashboard.finance.invoices.columns.amount')}: ${invoice.amount.toFixed(2)}`,
  ].join('\n')
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `invoice-${invoice.id}.txt`
  link.click()
  URL.revokeObjectURL(url)
}
