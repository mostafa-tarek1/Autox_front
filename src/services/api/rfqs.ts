import type { QuoteRequest } from '@/components/quotes/types'
import { api, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import type { PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * Quotation requests (spec 014, ../Autox/specs/014-rfq/api.md): the trader lists catalog parts,
 * every supplier offering all of them is invited, offers come back as «المورد N». Accepting one
 * creates an order paid by bank transfer only. Amounts here are halalas (integers).
 */

export type RfqStatus = QuoteRequest['status']

/**
 * A requested part. `type`, `type_label`, `brand` and `origin` describe the part as it is now
 * (spec 023 §1): `null` once it is removed or before it is classified, absent on older servers.
 */
export interface RfqItem {
  part_id: number
  part_number: string
  part_name: string
  quantity: number
  type?: PartType | null
  type_label?: string | null
  brand?: string | null
  origin?: string | null
}

export interface RfqListEntry {
  reference: string
  status: RfqStatus
  status_label: string
  items_count: number
  offers_count: number
  response_deadline_at: string
  valid_until: string
  created_at: string
  /** The requested parts (spec 023 §2); absent on older servers. */
  items?: RfqItem[]
}

export interface RfqOffer {
  label: string
  label_position: number
  accepted: boolean
  version: number
  subtotal_halalas: number
  vat_halalas: number
  total_halalas: number
  quoted_at: string
  lines: Array<{
    part_id: number
    part_number: string
    part_name: string
    quantity: number
    unit_total_halalas: number
    line_total_halalas: number
  }>
}

export interface Rfq extends Omit<RfqListEntry, 'items_count' | 'offers_count' | 'items'> {
  cancelled_at: string | null
  closed_at: string | null
  order_reference: string | null
  can_accept: boolean
  can_cancel: boolean
  items: RfqItem[]
  /** Standing offers only, cheapest first. */
  offers: RfqOffer[]
}

export interface RfqLine {
  part_id: number
  quantity: number
}

export interface RfqPreview {
  eligible_suppliers: number
  blocking_parts: Array<{ id: number; number: string; name: string }>
  no_single_supplier: boolean
}

/** 20 per page, newest first. */
export function fetchRfqs(page = 1): Promise<{ rfqs: RfqListEntry[]; meta: PageMeta }> {
  return api<{ rfqs: RfqListEntry[]; meta: PageMeta }>('rfqs', { query: { page } })
}

export function fetchRfq(reference: string): Promise<Rfq> {
  return api<Rfq>(`rfqs/${encodeURIComponent(reference)}`)
}

/** What the quotes screen shows of a request. */
export type RfqCard = Omit<Rfq, 'cancelled_at' | 'closed_at'>

/**
 * A request from the list, read on its own only when the list is not enough. The list sends the
 * parts (spec 023 §2) but not the offers or the order an accepted offer made, so a request with
 * offers, an accepted one, or any request from a server without parts in the list, is read. The
 * rest can be cancelled while open or awaiting acceptance, as the request's page says.
 */
export function rfqOf(entry: RfqListEntry): Promise<RfqCard> {
  if (!entry.items || entry.offers_count > 0 || entry.status === 'accepted') {
    return fetchRfq(entry.reference)
  }
  const { items_count: _items, offers_count: _offers, items, ...rest } = entry
  const live = entry.status === 'open' || entry.status === 'quoting_closed'
  return Promise.resolve({
    ...rest,
    items,
    offers: [],
    order_reference: null,
    can_accept: false,
    can_cancel: live,
  })
}

/** How many suppliers offer every part, without sending anything. */
export function previewRfq(items: RfqLine[]): Promise<RfqPreview> {
  return api<RfqPreview>('rfqs/preview', { method: 'POST', body: { items } })
}

/**
 * Sends the request to every eligible supplier. `422` `too_many_open_rfqs` (5 open at most),
 * `no_eligible_suppliers` (+ `blocking_parts`, `no_single_supplier`), or validation on `items.N.*`.
 */
export function sendRfq(items: RfqLine[]): Promise<ApiEnvelope<Rfq>> {
  return apiEnvelope<Rfq>('rfqs', { method: 'POST', body: { items } })
}

/**
 * Accepts one offer at the version the trader saw. `409 offer_changed` (read it again and show
 * the new prices), `409 offer_not_available`, `422 rfq_not_open`, `rfq_offer_expired`,
 * `supplier_unavailable`.
 */
export function acceptOffer(
  reference: string,
  position: number,
  version: number,
): Promise<{ order_reference: string; rfq: Rfq }> {
  return api<{ order_reference: string; rfq: Rfq }>(
    `rfqs/${encodeURIComponent(reference)}/offers/${position}/accept`,
    { method: 'POST', body: { version } },
  )
}

/** From `open` or `quoting_closed` only (`422 rfq_not_open` otherwise). */
export function cancelRfq(reference: string): Promise<Rfq> {
  return api<Rfq>(`rfqs/${encodeURIComponent(reference)}/cancel`, { method: 'POST' })
}

/** `formatDate` gives the request date, `formatMoment` its deadlines (with their time). */
export function toQuoteRequest(
  rfq: RfqCard,
  formatDate: (value: string | null | undefined) => string,
  formatMoment: (value: string | null | undefined) => string = formatDate,
): QuoteRequest {
  return {
    id: rfq.reference,
    date: formatDate(rfq.created_at),
    status: rfq.status,
    statusLabel: rfq.status_label,
    respondBy: formatMoment(rfq.response_deadline_at),
    validUntil: formatMoment(rfq.valid_until),
    items: rfq.items.map((item) => ({
      id: String(item.part_id),
      name: item.part_name,
      partNumber: item.part_number,
      type: item.type ?? undefined,
      origin: item.origin ?? undefined,
      quantity: item.quantity,
    })),
    offers: rfq.offers.map((offer) => ({
      id: offer.label_position,
      supplier: offer.label,
      price: offer.total_halalas / 100,
      version: offer.version,
      accepted: offer.accepted,
    })),
    canAccept: rfq.can_accept,
    canCancel: rfq.can_cancel,
    orderReference: rfq.order_reference,
  }
}
