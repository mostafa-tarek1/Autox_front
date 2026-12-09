<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import MoneyIcon from '@/assets/icons/money-01--duotone-rounded.svg'
import CartIcon from '@/assets/icons/shopping-cart-01--duotone-rounded.svg'
import WalletDoneIcon from '@/assets/icons/wallet-done-01--duotone-rounded.svg'
import WalletRemoveIcon from '@/assets/icons/wallet-remove-01--duotone-rounded.svg'

import DashboardStatCard from './DashboardStatCard.vue'
import type { DashboardStatsData } from './home/supplierOrders'

/**
 * The home's tiles. The balances come from `GET supplier/wallet` (012 §2); no endpoint gives the
 * supplier its orders count or total sales yet, so those show «—» unless they are known to be 0.
 */
defineProps<{ stats: DashboardStatsData }>()
const { t } = useI18n()
</script>

<template>
  <section
    class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-6"
    :aria-label="t('dashboard.stats.label')"
  >
    <DashboardStatCard
      :label="t('dashboard.stats.orders')"
      :value="stats.ordersCount"
      :icon="CartIcon"
    />
    <DashboardStatCard
      :label="t('dashboard.stats.sales')"
      :value="stats.totalSales"
      :icon="MoneyIcon"
      currency
    />
    <DashboardStatCard
      :label="t('dashboard.stats.pending')"
      :value="stats.pendingBalance"
      :icon="WalletRemoveIcon"
      icon-class="text-orange"
      :hint="t('dashboard.home.pendingInfo')"
      currency
    />
    <DashboardStatCard
      :label="t('dashboard.stats.withdrawable')"
      :value="stats.withdrawableBalance"
      :icon="WalletDoneIcon"
      currency
    />
  </section>
</template>
