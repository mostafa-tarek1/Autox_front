import { supplierApi } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/**
 * What the dashboard's home reads besides its orders: the figures and balances of its tiles and
 * whether the supplier has any offer yet (the welcome screen).
 */

/** `GET supplier/stats` (spec 025 §5): «عدد الطلبات» and «اجمالي المبيعات». */
export interface SupplierStats {
  /** Paid orders holding the supplier's parts; an order paid in two payments counts once. */
  orders_count: number
  /**
   * The supplier's price × quantity in those orders, less what was refunded: before VAT and
   * before the commission, riyals as text («12500.00»).
   */
  total_sales: string
}

export function fetchSupplierStats(): Promise<SupplierStats> {
  return supplierApi<SupplierStats>('stats')
}

/** The balances of `GET supplier/wallet` (spec 012 §2) the tiles show, riyals as text. */
export interface SupplierWalletBalances {
  /** Dues of items not settled yet: «رصيد معلق». */
  restricted: string
  /** `available` when positive, else `"0.00"`: «رصيد قابل للسحب». */
  withdrawable: string
}

export function fetchWalletBalances(): Promise<SupplierWalletBalances> {
  return supplierApi<SupplierWalletBalances>('wallet')
}

/** How many offers the supplier has (`GET supplier/offers`, spec 005), read from the first page. */
export async function fetchOffersTotal(): Promise<number> {
  const { meta } = await supplierApi<{ meta: PageMeta }>('offers', { query: { page: 1 } })
  return meta.total
}
