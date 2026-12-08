import type { LocalizedText } from '@/composables/useLocalizedText'

export type NotificationKind =
  'quoteOffer' | 'availabilityConfirmed' | 'newOrder' | 'quoteRequest' | 'payout'

/** A line of the bell's menu (Figma 1008:10947): an icon, the message, then its text or amount. */
export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  body?: string
  /** Shown in place of `body`, under a quote-offer message. */
  amount?: number
  time: string
}

/** A supplier dashboard notification, mock data until round four wires it. */
export interface AppNotification {
  id: string
  kind: NotificationKind
  /** Message parameters, e.g. supplier name or order number. */
  params: Record<string, LocalizedText>
  /** Offer amount, shown under a quote-offer message. */
  amount?: number
  time: string
}

/** Supplier dashboard notifications (new orders, quote requests, payouts). */
export const mockSupplierNotifications: AppNotification[] = [
  { id: 's-1', kind: 'newOrder', params: { order: '#12345' }, time: '9:39 AM' },
  { id: 's-2', kind: 'quoteRequest', params: { customer: 'فهد العتيبي' }, time: '9:20 AM' },
  { id: 's-3', kind: 'payout', params: {}, amount: 250, time: '8:05 AM' },
]
