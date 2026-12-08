import { ref } from 'vue'

import type { NotificationItem } from '@/components/layout/notifications'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  toNotificationItem,
} from '@/services/api/notifications'

/** How many of the latest notifications the bell's menu lists. */
export const MENU_SIZE = 10

/**
 * The trader's bell: the unread count for its badge, and the latest notifications once opened.
 * Opening the menu reads them all, so the badge empties. Call from the browser only.
 */
export function useTraderNotifications() {
  const errorMessage = useApiErrorMessage()
  const { formatDeadline } = useDateTime()

  const items = ref<NotificationItem[]>([])
  const unread = ref(0)
  const loading = ref(false)
  const error = ref('')

  async function refreshCount(): Promise<void> {
    try {
      unread.value = await fetchUnreadCount()
    } catch {
      // The badge keeps its last count; the menu says what failed when opened.
    }
  }

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const { notifications } = await fetchNotifications(1, MENU_SIZE)
      // Today's show their time, older ones their date too («16/10/2027 10:00 PM»).
      items.value = notifications.map((entry) => toNotificationItem(entry, formatDeadline))
      if (unread.value > 0 || notifications.some((entry) => !entry.is_read)) {
        await markAllNotificationsRead()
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
