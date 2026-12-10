import type { PartType } from '@/types/catalog'

/**
 * A quotation request as the supplier dashboard shows it (spec 014 §2, 025 §9). The design's chips:
 * - awaitingOffer: no standing offer yet (never priced, or withdrawn while replies are open)
 * - offerSent: the supplier's offer stands
 * - accepted: the trader accepted it (`won`)
 * - closed: the request ended without this supplier's offer
 * - declined: the supplier said the quantity is not available («اعتذرت», 025 §16); not in the design
 * - awaitingPayment / approved: the design splits `won` by the order's payment, which the RFQ API
 *   does not tell the supplier; kept for when it does.
 */
export type SupplierQuoteStatus =
  | 'awaitingOffer'
  | 'offerSent'
  | 'awaitingPayment'
  | 'accepted'
  | 'approved'
  | 'closed'
  | 'declined'

export interface SupplierQuoteItem {
  /** `rfq_item_id`: what an offer line prices. */
  id: number
  name: string
  partNumber: string
  /** The catalog's «أصلي · اليابان»; `null` for a part that is not in the catalog. */
  type: PartType | null
  /** The API's name for `type`, in the UI language; shown instead of ours when sent. */
  typeLabel: string | null
  origin: string | null
  quantity: number
  /** The supplier's price of one piece before VAT, SAR, while its offer stands; `null` otherwise. */
  unitPrice: number | null
}

/** The supplier's standing offer as the platform fixed it (spec 014 FR-002), SAR. */
export interface SupplierQuoteOffer {
  /** Before VAT. */
  total: number
  /** What the supplier gets: the total less the platform's commission. */
  net: number
  /** The commission, in percent («4»). */
  commissionPercent: number
}

export interface SupplierQuote {
  reference: string
  status: SupplierQuoteStatus
  /** When the supplier was invited (ISO): the list's date, and its order. */
  createdAt: string
  /** The offer before VAT, SAR (`offered_total`); `null` before the first offer or withdrawn. */
  offeredPrice: number | null
  /** The offer stands (sent, not withdrawn). */
  hasOffer: boolean
  canQuote: boolean
  canWithdraw: boolean
  /** The offer's lines and net, once the request is read on its own and while the offer counts. */
  offer: SupplierQuoteOffer | null
  /** The requested parts; `null` until the request is read on its own. */
  items: SupplierQuoteItem[] | null
}
