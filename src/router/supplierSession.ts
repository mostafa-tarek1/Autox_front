import type { Router } from 'vue-router'

import type { SupplierSessionConfig } from '@/services/api/client'
import { readStoredSupplierToken, useSupplierSessionStore } from '@/stores/supplierSession'

/**
 * How the API client keeps the supplier's session (src/nuxt/plugins/api.ts): its token, renewed
 * by `supplier/auth/refresh` when it has expired (spec 025 §1), and where the dashboard goes when
 * a supplier call says the session is over (`401` past renewal: sign in again, then back), the
 * account is suspended (`403` `supplier.active`: the suspended screen with the admin's reason) or
 * the current terms are not accepted yet (`403` `supplier.terms`: the terms page). A suspension
 * revokes the tokens, so the renewal is refused and the sign-in's `403` shows the suspended screen.
 */
export function supplierSessionHooks(
  router: Router,
  session: ReturnType<typeof useSupplierSessionStore>,
): SupplierSessionConfig {
  return {
    getToken: () => readStoredSupplierToken(),
    renewToken: (stale) => session.renew(stale),
    onUnauthorized: () => {
      session.clear()
      const current = router.currentRoute.value
      if (current.name !== 'supplier-login') {
        const back = current.meta.signedIn === 'supplier' ? { redirect: current.fullPath } : {}
        void router.replace({ name: 'supplier-login', query: back })
      }
    },
    onSuspended: (reason) => {
      session.clear()
      if (router.currentRoute.value.name !== 'dashboard-suspended') {
        void router.replace({ name: 'dashboard-suspended', state: { reason } })
      }
    },
    onTermsRequired: (version) => {
      session.markTermsRequired(version)
      const current = router.currentRoute.value
      if (current.name !== 'dashboard-terms') {
        const back = current.meta.signedIn === 'supplier' ? { redirect: current.fullPath } : {}
        void router.push({ name: 'dashboard-terms', query: back })
      }
    },
  }
}
