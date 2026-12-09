import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { ApiError } from '@/services/api/client'
import {
  forgetLinkAccess,
  readLinkAccess,
  type LinkAccess,
  type SupplierLink,
  type SupplierLinkKind,
} from '@/services/api/supplier/links'

/** Refusals that close the request to this access token: the PIN card says what to do. */
const GATED_STATUSES = [401, 404, 410, 423]

/**
 * A WhatsApp link's page (`/availability/{token}`, `/rfq/{token}`): the link from the route, and
 * its calls made with the access token the PIN bought (spec 022 §5). Without one, or once the
 * server stops taking it (`401` lapsed, `423` locked, `410` closed, `404` unknown), `needsPin`
 * shows the PIN card, which reads the link again and says why. Browser only (sessionStorage).
 */
export function useSupplierLink(kind: SupplierLinkKind) {
  const route = useRoute()
  const link = computed<SupplierLink | null>(() => {
    const token = route.params.token
    return typeof token === 'string' && token ? { kind, token } : null
  })
  /** `null` until known (once mounted): the page then shows the PIN card or the request. */
  const needsPin = ref<boolean | null>(null)

  /** Whether the tab holds a live access token for the link; shows the PIN card if not. */
  function hasAccess(): boolean {
    const granted = link.value ? readLinkAccess(link.value) : null
    needsPin.value = !granted
    return Boolean(granted)
  }

  /**
   * `send` with the link and its access token; `null` (and the PIN card) when there is none or the
   * server refused it. Any other refusal is thrown for the page to show.
   */
  async function call<T>(
    send: (link: SupplierLink, access: LinkAccess) => Promise<T>,
  ): Promise<T | null> {
    const current = link.value
    const granted = current ? readLinkAccess(current) : null
    if (!current || !granted) {
      needsPin.value = true
      return null
    }
    try {
      return await send(current, granted)
    } catch (caught) {
      if (caught instanceof ApiError && GATED_STATUSES.includes(caught.status)) {
        forgetLinkAccess(current)
        needsPin.value = true
        return null
      }
      throw caught
    }
  }

  return { link, needsPin, hasAccess, call }
}
