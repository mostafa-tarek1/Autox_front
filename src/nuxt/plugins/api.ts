import { defineNuxtPlugin, useRuntimeConfig } from 'nuxt/app'
import type { Router } from 'vue-router'

import { i18n } from '@/plugins/i18n'
import { accountStatusRoute, authRedirect } from '@/router/authGuard'
import { configureApi } from '@/services/api/client'
import { readStoredToken, useAuthStore } from '@/stores/auth'

/**
 * Connects the API client to the app (base URL from `runtimeConfig.public.apiBase`, token, UI
 * language) and guards the pages that need a signed-in trader (`meta.signedIn`).
 *
 * The guard runs in the browser only. Pages are pre-rendered signed out, so on the first load it
 * waits until the page is hydrated and then redirects; later navigations are checked before they
 * happen. A session that is over (a 401 past renewal: revoked, or two weeks since the code sign-in)
 * or an account that lost its approval (403) is handled here too.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const router = nuxtApp.$router as Router
  const auth = useAuthStore(nuxtApp.$pinia)

  configureApi({
    baseURL: useRuntimeConfig().public.apiBase,
    getToken: () => readStoredToken(),
    getLocale: () => i18n.global.locale.value,
    renewToken: (stale) => auth.renew(stale),
    onUnauthorized: () => {
      auth.clear()
      const current = router.currentRoute.value
      if (current.name !== 'login') {
        void router.replace({ name: 'login', query: { redirect: current.fullPath } })
      }
    },
    onAccountStatus: (status) => {
      if (status === 'suspended') {
        auth.clear()
      }
      const target = accountStatusRoute(status)
      if (target) {
        void router.replace(target)
      }
    },
  })

  if (import.meta.server) {
    return
  }

  router.beforeEach((to) => {
    if (nuxtApp.isHydrating) {
      return true
    }
    return authRedirect(to, readStoredToken() !== null) ?? true
  })

  nuxtApp.hook('app:mounted', () => {
    auth.restore()
    const redirect = authRedirect(router.currentRoute.value, auth.isSignedIn)
    if (redirect) {
      void router.replace(redirect)
    }
  })
})
