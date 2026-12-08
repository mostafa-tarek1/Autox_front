/**
 * Local mock data for installment vouchers (UI phase only).
 */
import tabbyLogo from '@/assets/images/billing/tabby.webp'
import tamaraLogo from '@/assets/images/billing/tamara.webp'

export type InstallmentStatus = 'paid' | 'processing' | 'rejected'
export type InstallmentProvider = 'tabby' | 'tamara'

export interface InstallmentRequest {
  id: string
  orderNumber: string
  customerName: string
  phone: string
  amount: number
  date: string
  note: string | null
  status: InstallmentStatus
  provider: InstallmentProvider
}

/**
 * Installment fee rate per provider, shown in the voucher summary ("الرسوم"). Placeholder values
 * for the UI phase; the API returns the real fee for each voucher.
 */
export const installmentFeeRates: Record<InstallmentProvider, number> = {
  tabby: 0.05,
  tamara: 0.05,
}

export const providerLogos: Record<InstallmentProvider, string> = {
  tabby: tabbyLogo,
  tamara: tamaraLogo,
}

export const installmentSummary = { totalSales: 100000, currentBalance: 200000 }

/** Row order as in the Figma table (490:8428). */
const requestStatuses: InstallmentStatus[] = [
  'paid',
  'processing',
  'rejected',
  'paid',
  'paid',
  'paid',
  'rejected',
  'paid',
  'rejected',
  'paid',
]

export const installmentRequests: InstallmentRequest[] = Array.from({ length: 10 }, (_, index) => ({
  id: `inst-${index + 1}`,
  orderNumber: '12345',
  customerName: 'احمد السيد',
  phone: '055123456789',
  amount: 2000,
  date: '2026-10-05',
  note: null,
  status: requestStatuses[index] ?? 'paid',
  provider: index === 1 || index === 4 ? 'tamara' : 'tabby',
}))
