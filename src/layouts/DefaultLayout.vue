<script setup lang="ts">
import { computed, type StyleValue } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import AppFooter from '@/components/layout/AppFooter.vue'
import AppNavbar from '@/components/layout/AppNavbar.vue'
import FeatureStrip from '@/components/layout/FeatureStrip.vue'
import SupportFab from '@/components/layout/SupportFab.vue'
import GuestNavbar from '@/components/public/landing/GuestNavbar.vue'
import AddedToCartToast from '@/components/shop/AddedToCartToast.vue'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const auth = useAuthStore()

/**
 * The public pages (contact, terms, privacy) are open to guests: they get the landing page's
 * header with «تسجيل الدخول». The session is read once mounted (the pages are pre-rendered signed
 * out), so a signed-in trader's header replaces the guest one after hydration; the trader's own
 * pages keep theirs from the first render.
 */
const isTrader = computed(() => route.meta.signedIn === 'trader' || auth.isSignedIn)

/**
 * Desktop uses each page's Figma gap above the footer; phones get a fixed 64px, which the features
 * strip's own top margin already gives when the page has one.
 */
const footerGapStyle = computed<StyleValue | undefined>(() =>
  route.meta.footerGap ? { '--footer-gap': `${route.meta.footerGap}px` } : undefined,
)
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <AppNavbar v-if="isTrader" />
    <GuestNavbar v-else active-section="" />
    <main
      id="main"
      class="flex-1"
      :class="{
        'lg:pb-(--footer-gap)': Boolean(route.meta.footerGap),
        'pb-16': Boolean(route.meta.footerGap) && !route.meta.featureStrip,
      }"
      :style="footerGapStyle"
    >
      <RouterView />
    </main>
    <section v-if="route.meta.featureStrip" class="mt-16 mb-10 lg:mt-[106px]">
      <FeatureStrip />
    </section>
    <AppFooter />
    <SupportFab />
    <AddedToCartToast />
  </div>
</template>
