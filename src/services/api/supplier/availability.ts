import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/**
 * Availability requests (spec 008 §2, 020 §1, 023 §15): the supplier's share of an order, its own
 * parts only, before payment. Newest first, 20 a page. Direct purchases never show here: the
 * supplier hears of them once paid, as shipments. An active account is enough (no `supplier.terms`).
 */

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
  can_reply: boolean
  items_count: number
}

export interface AvailabilityRequestItem {
  id: number
  part: { number: string; name: string }
  quantity: number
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

/** `status` filters by `awaiting_reply`, `replied` or `expired`; another value is a `422`. */
export function fetchAvailabilityRequests(
  page = 1,
  status?: Exclude<AvailabilityRequestStatus, 'cancelled'>,
): Promise<AvailabilityRequestPage> {
  return supplierApi<AvailabilityRequestPage>('availability-requests', {
    query: status ? { page, status } : { page },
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
