import { ref } from 'vue'

import type { NotificationItem } from '@/components/layout/notifications'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  toNotificationItem,
  type NotificationsInbox,
} from '@/services/api/notifications'

/** How many of the latest notifications the bell's menu lists. */
export const MENU_SIZE = 10

/**
 * A bell: the unread count for its badge, and the latest notifications once opened. Opening the
 * menu reads them all, so the badge empties. `inbox` is the trader's (the site's navbar) or the
 * supplier's (the dashboard). Call from the browser only.
 */
export function useNotificationsBell(inbox: NotificationsInbox) {
  const errorMessage = useApiErrorMessage()
  const { formatDeadline } = useDateTime()

  const items = ref<NotificationItem[]>([])
  const unread = ref(0)
  const loading = ref(false)
  const error = ref('')

  async function refreshCount(): Promise<void> {
    try {
      unread.value = await fetchUnreadCount(inbox)
    } catch {
      // The badge keeps its last count; the menu says what failed when opened.
    }
  }

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const { notifications } = await fetchNotifications(1, MENU_SIZE, inbox)
      // Today's show their time, older ones their date too («16/10/2027 10:00 PM»).
      items.value = notifications.map((entry) => toNotificationItem(entry, formatDeadline, inbox))
      if (unread.value > 0 || notifications.some((entry) => !entry.is_read)) {
        await markAllNotificationsRead(inbox)
        unread.value = 0
      }
    } catch (caught) {
      error.value = errorMessage(caught)
    } finally {
      loading.value = false
    }
  }

  return { items, unread, loading, error, refreshCount, load }
}

/** The trader's bell (the site's navbar). */
export function useTraderNotifications() {
  return useNotificationsBell('trader')
}

/** The supplier's bell (the dashboard's headers), on `supplier/notifications` (spec 018 §2). */
export function useSupplierNotifications() {
  return useNotificationsBell('supplier')
}
