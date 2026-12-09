import { ref } from 'vue'

import { fetchWalletBalances } from '@/services/api/supplier/home'
import { amount } from '@/services/api/types'

import { unknownStats, type DashboardStatsData } from './supplierOrders'

/**
 * The home's four tiles. The balances come from `GET supplier/wallet` (spec 012 §2: «رصيد معلق»
 * = `restricted`, «رصيد قابل للسحب» = `withdrawable`). No endpoint gives the supplier its orders
 * count or total sales: they show «—» unless the supplier has had no order at all, when both are 0.
 */
export function useDashboardStats() {
  const stats = ref<DashboardStatsData>({ ...unknownStats })

  async function loadBalances(): Promise<void> {
    try {
      const wallet = await fetchWalletBalances()
      stats.value = {
        ...stats.value,
        pendingBalance: amount(wallet.restricted),
        withdrawableBalance: amount(wallet.withdrawable),
      }
    } catch {
      // The tiles keep their dash; the page says what failed elsewhere.
    }
  }

  /** Nothing was ever asked of or paid to this supplier. */
  function noOrdersYet(): void {
    stats.value = { ...stats.value, ordersCount: 0, totalSales: 0 }
  }

  return { stats, loadBalances, noOrdersYet }
}
