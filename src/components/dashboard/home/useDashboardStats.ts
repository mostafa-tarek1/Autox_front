import { ref } from 'vue'

import { fetchSupplierStats, fetchWalletBalances } from '@/services/api/supplier/home'
import { amount } from '@/services/api/types'

import { unknownStats, type DashboardStatsData } from './supplierOrders'

/**
 * The home's four tiles. «عدد الطلبات» and «اجمالي المبيعات» come from `GET supplier/stats`
 * (spec 025 §5: paid orders, sales at the supplier's price before VAT), the balances from
 * `GET supplier/wallet` (012 §2: «رصيد معلق» = `restricted`, «رصيد قابل للسحب» = `withdrawable`).
 * Each read on its own: a tile whose read fails keeps its «—».
 */
export function useDashboardStats() {
  const stats = ref<DashboardStatsData>({ ...unknownStats })

  async function loadFigures(): Promise<void> {
    try {
      const figures = await fetchSupplierStats()
      stats.value = {
        ...stats.value,
        ordersCount: figures.orders_count,
        totalSales: amount(figures.total_sales),
      }
    } catch {
      // The tiles keep their dash; the page says what failed elsewhere.
    }
  }

  async function loadBalances(): Promise<void> {
    try {
      const wallet = await fetchWalletBalances()
      stats.value = {
        ...stats.value,
        pendingBalance: amount(wallet.restricted),
        withdrawableBalance: amount(wallet.withdrawable),
      }
    } catch {
      // As above.
    }
  }

  async function loadStats(): Promise<void> {
    await Promise.all([loadFigures(), loadBalances()])
  }

  return { stats, loadStats }
}
