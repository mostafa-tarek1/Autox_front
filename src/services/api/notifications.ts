import type { NotificationItem, NotificationKind } from '@/components/layout/notifications'
import { api, type ApiSession } from '@/services/api/client'
import type { PageMeta } from '@/services/api/types'

/**
 * In-app notifications (specs 015 §1, 013 §4, 019 §6): `title` and `body` come in the request's
 * language, newest first. `data.event` names what happened (`order_closed`, `rfq_first_offer`,
 * `voucher_paid`…); `action_url` is `null` for the trader's.
 *
 * The supplier's inbox has the same routes and envelope under `supplier/notifications`, read with
 * the supplier's token (spec 018 §2). Its `action_url` points at pages this app does not have yet
 * (`/rfq/{token}`, `/shipments/{id}`), so it is not followed.
 *
 * A withdrawal's message carries its figures in `data` too (spec 025 §2, both inboxes):
 * `withdrawal_executed` `amount` + `reference`, `withdrawal_rejected` `amount` + `reason`,
 * `supplier_withdrawals_held` `reason`. The trader's `rfq_first_offer` carries the first offer's
 * total, VAT included, as `amount` (spec 023 §22).
 */
export interface ApiNotification {
  id: number
  title: string
  body: string
  type: string
  type_label: string
  data: {
    event?: string
    /** A withdrawal's or a first offer's amount, SAR with 2 decimals (`"150.00"`). */
    amount?: string
    reference?: string
    reason?: string
  } | null
  action_url: string | null
  is_read: boolean
  read_at: string | null
  sent_at: string | null
  created_at: string
}

/** Whose inbox: the trader's (the default) or the supplier's. */
export type NotificationsInbox = ApiSession

function inboxPath(inbox: NotificationsInbox, path = ''): string {
  return `${inbox === 'supplier' ? 'supplier/notifications' : 'notifications'}${path}`
}

/** `perPage` from 1 to 50 (15 by default). */
export function fetchNotifications(
  page = 1,
  perPage = 15,
  inbox: NotificationsInbox = 'trader',
): Promise<{ notifications: ApiNotification[]; meta: PageMeta }> {
  return api<{ notifications: ApiNotification[]; meta: PageMeta }>(inboxPath(inbox), {
    query: { page, per_page: perPage },
    session: inbox,
  })
}

export async function fetchUnreadCount(inbox: NotificationsInbox = 'trader'): Promise<number> {
  const reply = await api<{ unread_count: number }>(inboxPath(inbox, '/unread-count'), {
    session: inbox,
  })
  return reply.unread_count
}

export async function markAllNotificationsRead(
  inbox: NotificationsInbox = 'trader',
): Promise<void> {
  await api(inboxPath(inbox, '/mark-all-read'), { method: 'POST', session: inbox })
}

/** The design's icon for a trader's event, by what it is about. */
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

/**
 * The design's icon for a supplier's event (018 §2): a quote request (`rfq_request`,
 * `rfq_closed`), an order (`availability_request`, `order_paid`, `supplier_items_cancelled`) or a
 * payout (`withdrawal_*`, `supplier_withdrawals_*`). Any other (`supplier_part_approved`,
 * `catalog_import_finished`) gets the check.
 */
export function supplierNotificationKind(event: string | undefined): NotificationKind {
  const name = event ?? ''
  if (name.startsWith('rfq_')) {
    return 'quoteRequest'
  }
  if (/^(order|availability|supplier_items)_/.test(name)) {
    return 'newOrder'
  }
  if (/^(supplier_)?(withdrawal|withdrawals|wallet|payout)_/.test(name)) {
    return 'payout'
  }
  return 'availabilityConfirmed'
}

/**
 * The events whose amount the design shows under the title instead of the text, and what goes
 * under the amount: a withdrawal's reference or reason, nothing under a first offer's total.
 */
const AMOUNT_NOTES: Record<string, 'reference' | 'reason' | null> = {
  withdrawal_executed: 'reference',
  withdrawal_rejected: 'reason',
  rfq_first_offer: null,
}

/**
 * A notification as the bell's menu shows it: the server's own title and text. A withdrawal
 * executed or refused shows its amount instead of the text (Figma 1008:10947), with its reference
 * or the reason under it, and a quote's first offer its total («200 ﷼», the trader's bell frame);
 * without an amount, the text as usual.
 */
export function toNotificationItem(
  notification: ApiNotification,
  formatTime: (value: string) => string,
  inbox: NotificationsInbox = 'trader',
): NotificationItem {
  const event = notification.data?.event
  const item: NotificationItem = {
    id: String(notification.id),
    kind: inbox === 'supplier' ? supplierNotificationKind(event) : notificationKind(event),
    title: notification.title,
    body: notification.body,
    time: formatTime(notification.sent_at ?? notification.created_at),
  }
  const noteKind = event && Object.hasOwn(AMOUNT_NOTES, event) ? AMOUNT_NOTES[event] : undefined
  const figure = notification.data?.amount
  const amount = figure ? Number(figure) : Number.NaN
  if (noteKind === undefined || !Number.isFinite(amount)) {
    return item
  }
  const note = noteKind ? notification.data?.[noteKind]?.trim() : undefined
  return { ...item, amount, ...(noteKind && note ? { note: { kind: noteKind, text: note } } : {}) }
}
