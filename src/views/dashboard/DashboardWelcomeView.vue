<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'

import DashboardStats from '@/components/dashboard/DashboardStats.vue'
import WelcomeEmptyState from '@/components/dashboard/home/WelcomeEmptyState.vue'
import { useDashboardStats } from '@/components/dashboard/home/useDashboardStats'
import { fetchAvailabilityRequests } from '@/services/api/supplier/availability'
import { fetchOffersTotal } from '@/services/api/supplier/home'
import { fetchShipments } from '@/services/api/supplier/shipments'

/**
 * «ترحيب» (Figma 768:16476): a supplier with no offer and no order yet, so no orders and no sales;
 * its balances are read all the same. One that has any goes to the orders.
 */
const router = useRouter()
const { stats, loadBalances, noOrdersYet } = useDashboardStats()

async function checkActivity(): Promise<void> {
  try {
    const [offers, requests, shipments] = await Promise.all([
      fetchOffersTotal(),
      fetchAvailabilityRequests(1),
      fetchShipments(1),
    ])
    if (offers > 0 || requests.meta.total > 0 || shipments.meta.total > 0) {
      await router.replace({ name: 'dashboard' })
      return
    }
    noOrdersYet()
  } catch {
    // The welcome stays, its tiles dashed.
  }
}

onMounted(() => {
  void loadBalances()
  void checkActivity()
})
</script>

<template>
  <div class="flex flex-col gap-8 sm:gap-16">
    <DashboardStats :stats="stats" />
    <WelcomeEmptyState />
  </div>
</template>
