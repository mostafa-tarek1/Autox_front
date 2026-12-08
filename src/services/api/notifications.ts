import type { NotificationItem, NotificationKind } from '@/components/layout/notifications'
import { api } from '@/services/api/client'
import type { PageMeta } from '@/services/api/types'

/**
 * The trader's in-app notifications (specs 015 §1, 013 §4, 019 §6): `title` and `body` come in
 * the request's language, newest first. `data.event` names what happened (`order_closed`,
 * `rfq_first_offer`, `voucher_paid`…); `action_url` is `null` for them all.
 */
export interface ApiNotification {
  id: number
  title: string
  body: string
  type: string
  type_label: string
  data: { event?: string } | null
  action_url: string | null
  is_read: boolean
  read_at: string | null
  sent_at: string | null
  created_at: string
}

/** `perPage` from 1 to 50 (15 by default). */
export function fetchNotifications(
  page = 1,
  perPage = 15,
): Promise<{ notifications: ApiNotification[]; meta: PageMeta }> {
  return api<{ notifications: ApiNotification[]; meta: PageMeta }>('notifications', {
    query: { page, per_page: perPage },
  })
}

export async function fetchUnreadCount(): Promise<number> {
  return (await api<{ unread_count: number }>('notifications/unread-count')).unread_count
}

export async function markAllNotificationsRead(): Promise<void> {
  await api('notifications/mark-all-read', { method: 'POST' })
}

/** The design's icon for an event, by what it is about. */
export function notificationKind(event: string | undefined): NotificationKind {
  const name = event ?? ''
  if (name.startsWith('rfq_')) {
    return 'quoteOffer'
  }
  if (name.startsWith('return_')) {
    return 'newOrder'
  }
  if (/^(payment|transfer|withdrawal|wallet|voucher|installment)_/.test(name)) {
    return 'payout'
  }
  return 'availabilityConfirmed'
}

/** A notification as the bell's menu shows it: the server's own title and text. */
export function toNotificationItem(
  notification: ApiNotification,
  formatTime: (value: string) => string,
): NotificationItem {
  return {
    id: String(notification.id),
    kind: notificationKind(notification.data?.event),
    title: notification.title,
    body: notification.body,
    time: formatTime(notification.sent_at ?? notification.created_at),
  }
}
