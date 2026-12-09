export type NotificationKind =
  'quoteOffer' | 'availabilityConfirmed' | 'newOrder' | 'quoteRequest' | 'payout'

/** A line of the bell's menu (Figma 1008:10947): an icon, the message, then its text or amount. */
export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  body?: string
  /**
   * Shown in place of `body`, under a payout message. The API words the amount in `body` and
   * gives no figure of its own, so nothing sets it yet.
   */
  amount?: number
  time: string
}
