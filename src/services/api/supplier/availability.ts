import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * Availability requests (spec 008 §2, 020 §1, 023 §15, 025 §6): the supplier's share of an order,
 * its own parts only, before payment. Newest first, 20 a page. Direct purchases never show here:
 * the supplier hears of them once paid, as shipments. An active account is enough (no
 * `supplier.terms`).
 */

/**
 * The part on a line of the supplier's requests and shipments (025 §6–7, shaped as 023 §1): number
 * and name as ordered; type, brand and origin are the part's now, each `null` when the part is not
 * classified.
 */
export interface SupplierOrderPart {
  id: number
  number: string
  name: string
  type: PartType | null
  type_label: string | null
  brand: string | null
  /** Public URL. */
  brand_logo: string | null
  origin: string | null
}

/**
 * The order of both supplier order lists (025 أساسيات): by arrival (requests) or payment
 * (shipments), or the highest total first; newest first without it. `lowest` is a `422` here.
 */
export type SupplierOrderSort = 'newest' | 'oldest' | 'highest'

export interface SupplierOrderFilters {
  /** The order number or part of it, any case: a leading «#» is dropped, 50 characters at most. */
  search?: string
  sort?: SupplierOrderSort | null
}

/** The query both lists take; the client leaves out what is unset (an empty `search` is a `422`). */
export function orderListQuery(
  page: number,
  { search = '', sort = null }: SupplierOrderFilters,
): { page: number; search: string; sort: SupplierOrderSort | null } {
  return { page, search: search.trim().replace(/^#/, '').trim().slice(0, 50), sort }
}

/** `cancelled`: the trader called off every item it was still asked about (023 §15). */
export type AvailabilityRequestStatus = 'awaiting_reply' | 'replied' | 'expired' | 'cancelled'

export type AvailabilityItemStatus =
  'awaiting' | 'available' | 'unavailable' | 'lapsed' | 'paying' | 'paid' | 'cancelled'

export interface AvailabilityRequestSummary {
  id: number
  number: string
  status: AvailabilityRequestStatus
  status_label: string
  response_deadline_at: string
  replied_at: string | null
  /** Once replied with an item available: until when the trader may pay. */
  payment_deadline_at: string | null
  /**
   * «بانتظار الدفع» (025 §15): replied, before the payment deadline, with an item still
   * `available` or `paying`. A supplier's cancel keeps `replied` and the deadline, so the deadline
   * alone cannot tell. In the list, the detail and the WhatsApp link; an older server omits it.
   */
  awaiting_payment?: boolean
  can_reply: boolean
  /**
   * The supplier may still call off its part before payment (025 §15): the button shows by it, never
   * worked out here. Only from the account; the WhatsApp link has no cancel and no flag.
   */
  can_cancel?: boolean
  items_count: number
  /** When the request reached the supplier (025 §6). */
  created_at: string | null
  /** The supplier's price × quantity over its items, before VAT («450.00»). */
  total: string
}

export interface AvailabilityRequestItem {
  id: number
  part: SupplierOrderPart
  quantity: number
  /** The supplier's price before VAT, for one piece and for the line (025 §6). */
  unit_price: string
  line_total: string
  status: AvailabilityItemStatus
  status_label: string
}

export interface AvailabilityRequest extends AvailabilityRequestSummary {
  items: AvailabilityRequestItem[]
}

export interface AvailabilityRequestPage {
  requests: AvailabilityRequestSummary[]
  meta: PageMeta
}

export interface AvailabilityRequestFilters extends SupplierOrderFilters {
  /** `awaiting_reply`, `replied` or `expired`; another value is a `422`. */
  status?: Exclude<AvailabilityRequestStatus, 'cancelled'>
}

export function fetchAvailabilityRequests(
  page = 1,
  { status, ...filters }: AvailabilityRequestFilters = {},
): Promise<AvailabilityRequestPage> {
  return supplierApi<AvailabilityRequestPage>('availability-requests', {
    query: { ...orderListQuery(page, filters), status },
  })
}

/** Another supplier's, or none: `404` «طلب تأكيد التوفر غير موجود.». */
export function fetchAvailabilityRequest(id: number): Promise<AvailabilityRequest> {
  return supplierApi<AvailabilityRequest>(`availability-requests/${id}`)
}

/** One part's answer: every part of the request, once (C-112). A short quantity is `false`. */
export interface AvailabilityReplyItem {
  id: number
  available: boolean
}

/**
 * Answers the request from the dashboard (008 §2): final, and the trader hears of it at once (SMS
 * and notification); an available part starts the payment deadline. `409 closed` (answered or
 * expired), `422 deadline_passed` / `incomplete`. The reply's message is the server's
 * («سُجّل ردك على الطلب. شكرًا لك.»).
 */
export function replyToAvailabilityRequest(
  id: number,
  items: AvailabilityReplyItem[],
): Promise<ApiEnvelope<AvailabilityRequest>> {
  return supplierApiEnvelope<AvailabilityRequest>(`availability-requests/${id}/reply`, {
    method: 'POST',
    body: { items },
  })
}

/**
 * Calls off the supplier's part before payment (025 §15): awaiting its answer, every part becomes
 * unavailable (as answering so); awaiting payment, its available parts lapse and leave the order.
 * The trader hears of it either way. `409` `payment_started` (the trader began paying) or
 * `not_cancellable` (nothing left to call off), with the server's message.
 */
export function cancelAvailabilityRequest(id: number): Promise<ApiEnvelope<AvailabilityRequest>> {
  return supplierApiEnvelope<AvailabilityRequest>(`availability-requests/${id}/cancel`, {
    method: 'POST',
  })
}
