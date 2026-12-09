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
 * «ترحيب» (Figma 768:16476): a supplier with no offer and no order yet. Its tiles are read all
 * the same (`GET supplier/stats` and the wallet). One that has any offer or order goes to the
 * orders.
 */
const router = useRouter()
const { stats, loadStats } = useDashboardStats()

async function checkActivity(): Promise<void> {
  try {
    const [offers, requests, shipments] = await Promise.all([
      fetchOffersTotal(),
      fetchAvailabilityRequests(),
      fetchShipments(),
    ])
    if (offers > 0 || requests.meta.total > 0 || shipments.meta.total > 0) {
      await router.replace({ name: 'dashboard' })
    }
  } catch {
    // The welcome stays.
  }
}

onMounted(() => {
  void loadStats()
  void checkActivity()
})
</script>

<template>
  <div class="flex flex-col gap-8 sm:gap-16">
    <DashboardStats :stats="stats" />
    <WelcomeEmptyState />
  </div>
</template>
