import type { PartType } from '@/types/catalog'

/**
 * A quotation request as the supplier dashboard shows it (spec 014 §2). The design's chips:
 * - awaitingOffer: no standing offer yet (never priced, or withdrawn while replies are open)
 * - offerSent: the supplier's offer stands
 * - accepted: the trader accepted it (`won`)
 * - closed: the request ended without this supplier's offer
 * - awaitingPayment / approved: the design splits `won` by the order's payment, which the RFQ API
 *   does not tell the supplier; kept for when it does.
 */
export type SupplierQuoteStatus =
  'awaitingOffer' | 'offerSent' | 'awaitingPayment' | 'accepted' | 'approved' | 'closed'

export interface SupplierQuoteItem {
  /** `rfq_item_id`: what an offer line prices. */
  id: number
  name: string
  partNumber: string
  /** «أصلي · اليابان», when the API classifies the part (not sent to suppliers yet). */
  type?: PartType
  origin?: string
  quantity: number
}

export interface SupplierQuote {
  reference: string
  status: SupplierQuoteStatus
  /** When the offer was last priced (ISO); `null` before the first offer. */
  quotedAt: string | null
  /** The offer before VAT, SAR; `null` without an offer or when the list does not send it. */
  offeredPrice: number | null
  /** The offer stands (sent, not withdrawn). */
  hasOffer: boolean
  canQuote: boolean
  canWithdraw: boolean
  /** The requested parts; `null` until the request is read on its own. */
  items: SupplierQuoteItem[] | null
}
