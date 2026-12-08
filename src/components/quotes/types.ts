import type { PartType } from '@/types/catalog'

/** A quotation request as the quotes screens show it. */

export type QuoteStatus = 'open' | 'quoting_closed' | 'accepted' | 'cancelled' | 'expired'

export interface QuoteItem {
  id: string
  name: string
  partNumber: string
  /** «أصلي · اليابان» next to the number, when the API classifies the part. */
  type?: PartType
  origin?: string
  quantity: number
}

/** A supplier's offer: «المورد N» only, never who it is. */
export interface QuoteOffer {
  /** `label_position`: what accepting it sends. */
  id: number
  supplier: string
  /** Total with VAT, SAR. */
  price: number
  /** The version the trader saw; accepting a changed offer is refused. */
  version: number
  accepted: boolean
}

export interface QuoteRequest {
  id: string
  date: string
  status: QuoteStatus
  statusLabel: string
  /** When suppliers stop answering, and when the offers stop being valid. */
  respondBy: string
  validUntil: string
  items: QuoteItem[]
  offers: QuoteOffer[]
  canAccept: boolean
  canCancel: boolean
  /** The order an accepted offer created, paid by bank transfer. */
  orderReference: string | null
}

/** A catalog part picked for a quotation request. */
export interface QuotePart {
  id: number
  number: string
  name: string
  /** «تويوتا · أصلي · اليابان», when the search gave it. */
  details?: string
}
