export type NotificationKind =
  'quoteOffer' | 'availabilityConfirmed' | 'newOrder' | 'quoteRequest' | 'payout'

/** A line of the bell's menu (Figma 1008:10947): an icon, the message, then its text or amount. */
export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  body?: string
  /**
   * Shown in place of `body`: a withdrawal's amount (`data.amount`, spec 025 §2) or a quote's
   * first offer total (spec 023 §22).
   */
  amount?: number
  /** Under the amount, what `body` said besides it: the withdrawal's reference, or why it was refused. */
  note?: { kind: 'reference' | 'reason'; text: string }
  time: string
}
