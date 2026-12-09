<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BackLogoHeader from '@/components/dashboard/layout/BackLogoHeader.vue'
import DashboardFooter from '@/components/dashboard/layout/DashboardFooter.vue'
import SupplierLinkGate from '@/components/dashboard/links/SupplierLinkGate.vue'
import type { SupplierLink } from '@/services/api/supplier/links'

/**
 * "يرجي ادخال كود PIN للدخول" (Figma "PIN" 1195:16117) as a page of its own:
 * `?link=rfq|availability&token=…` goes on to the link's page (`/rfq/{token}`,
 * `/availability/{token}`), which asks for the PIN and then shows the request. Without a link it
 * says the link is not valid. Read once mounted: the page is pre-rendered without a query.
 */
const route = useRoute()
const router = useRouter()
const ready = ref(false)
const link = ref<SupplierLink | null>(null)

onMounted(async () => {
  const kind = route.query.link
  const token = route.query.token
  if ((kind === 'availability' || kind === 'rfq') && typeof token === 'string' && token) {
    await router.replace({
      name: kind === 'rfq' ? 'supplier-rfq-link' : 'supplier-availability-link',
      params: { token },
    })
    return
  }
  ready.value = true
})
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface">
    <BackLogoHeader />
    <main id="main" class="flex flex-1 justify-center px-4 pt-16 pb-16 sm:pt-[157px]">
      <SupplierLinkGate v-if="ready" :link="link" />
    </main>
    <DashboardFooter />
  </div>
</template>
