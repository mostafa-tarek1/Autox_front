import type {
  OrderItem as UiOrderItem,
  OrderRequest,
  OrderStatus as UiOrderStatus,
  ReturnRequest,
  SellerOrder,
} from '@/components/orders/types'
import { api, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import type { PaymentIssue } from '@/services/api/payments'
import { amount, supplierNumber, type Money, type PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * Orders, their checkout, shipments, returns and invoices (specs 008, 009, 010, 011, 014, 020). A
 * `reference` is 10 characters. The trader never sees a supplier: items carry «المورد N» only.
 */

/**
 * The part on an order, shipment or return line. Number and name are copied when ordered; type,
 * brand and origin are the part's now (spec 023 §1), `null` once it is removed or unclassified,
 * and missing on a server before 023.
 */
export interface OrderPart {
  id: number
  number: string
  name: string
  type?: PartType | null
  type_label?: string | null
  brand?: string | null
  /** Public URL (spec 023 §12). */
  brand_logo?: string | null
  origin?: string | null
}

/** What an item row shows of its part beyond the name and number. */
export function partDetails(
  part: OrderPart,
): Pick<UiOrderItem, 'type' | 'countryName' | 'brandName' | 'brandLogo'> {
  return {
    type: part.type ?? undefined,
    countryName: part.origin ?? undefined,
    brandName: part.brand ?? undefined,
    brandLogo: part.brand_logo ?? undefined,
  }
}

/** `cancelled`: the trader cancelled it before paying («ألغاه التاجر», C-286), for good. */
export type OrderItemStatus =
  'awaiting' | 'available' | 'unavailable' | 'lapsed' | 'paying' | 'paid' | 'cancelled'

export interface OrderItem {
  id: number
  label: string
  part: OrderPart
  quantity: number
  unit_price: Money
  line_total: string
  status: OrderItemStatus
  status_label: string
  /** Set only while the item is `available`. */
  payment_deadline_at: string | null
  /**
   * The trader may still cancel it: an open order's item `awaiting` or `available` (C-286). Sent
   * by `GET orders` and `GET orders/{ref}` only, not in payments or checkout.
   */
  can_cancel?: boolean
}

export interface Order {
  reference: string
  status: 'open' | 'closed'
  status_label: string
  source?: 'cart' | 'rfq' | 'stock'
  requested_at: string
  closed_at: string | null
  items: OrderItem[]
}

export interface OrderCheckout {
  reference: string
  /** The items payable now (`available`, within their deadline), all `selected`. */
  items: Array<OrderItem & { selected: boolean }>
  total: string
  shipping: {
    name: string
    phone: string
    address_id: number | null
    city: { id: number; name: string } | null
    address: string | null
  }
  shipping_note: string
  can_checkout: boolean
  blockers: Array<{ code: 'no_available_items' | 'address_incomplete'; message: string }>
}

/** The references' alphabet (spec 011): digits and capitals without 0, 1, I, L and O. */
const REFERENCE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/

/** A whole order (or return) reference, in capitals: another one is a `404` from its route. */
export function isReference(value: string): boolean {
  return REFERENCE.test(value)
}

export function fetchOrder(reference: string): Promise<Order> {
  return api<Order>(`orders/${encodeURIComponent(reference)}`)
}

/**
 * Cancels items before they are paid («حذف الطلب» on a seller's part, C-286): all of them or none.
 * `200` with the whole order (it may now be `closed`). `422` `items_not_cancellable` (`item_ids`:
 * the ones that could not be): nothing was cancelled, so the order is read again.
 */
export function cancelOrderItems(reference: string, itemIds: number[]): Promise<Order> {
  return api<Order>(`orders/${encodeURIComponent(reference)}/cancellations`, {
    method: 'POST',
    body: { item_ids: itemIds },
  })
}

/** Read only: nothing is reserved until a payment is opened. */
export function fetchCheckout(reference: string): Promise<OrderCheckout> {
  return api<OrderCheckout>(`orders/${encodeURIComponent(reference)}/checkout`)
}

/** A row of `GET orders`: counts only, the items are on the order's own page. */
export interface OrderListEntry {
  reference: string
  status: 'open' | 'closed'
  status_label: string
  source: 'cart' | 'rfq' | 'stock'
  requested_at: string
  closed_at: string | null
  items_count: number
  awaiting_count: number
  available_count: number
  paid_count: number
  /** The items as `GET orders/{ref}` gives them (spec 023 §2); absent on older servers. */
  items?: OrderItem[]
}

/** 20 per page, newest first. There is no status filter. */
/** `status` keeps only the open or the closed orders (spec 023 §2); without it, all of them. */
/** The longest `search` the API takes (spec 023 §2); a longer one is a `422`. */
export const ORDER_SEARCH_MAX = 30

/**
 * A page of the trader's orders. `search` is part of an order number: the server drops «#» and
 * spaces and ignores case (spec 023 §2), so the box's text can go as typed.
 */
export function fetchOrders(
  page = 1,
  status?: Order['status'],
  search?: string,
): Promise<{ orders: OrderListEntry[]; meta: PageMeta }> {
  return api<{ orders: OrderListEntry[]; meta: PageMeta }>('orders', {
    query: {
      page,
      ...(status ? { status } : {}),
      ...(search ? { search: search.slice(0, ORDER_SEARCH_MAX) } : {}),
    },
  })
}

/** The order behind a list entry: the list's own items when it sends them, else it is read. */
export function orderOf(entry: OrderListEntry): Promise<Order> {
  return entry.items
    ? Promise.resolve({ ...entry, items: entry.items })
    : fetchOrder(entry.reference)
}

/**
 * Reads `GET orders` pages from `page` on and keeps the rows `match` accepts, until `wanted` rows
 * are found or the pages end. `status` asks the server for open or closed orders only; `match`
 * still checks each row, for servers that ignore the filter.
 */
export async function collectOrders(
  page: number,
  wanted: number,
  match: (entry: OrderListEntry) => boolean,
  status?: Order['status'],
  search?: string,
): Promise<{ entries: OrderListEntry[]; nextPage: number | null }> {
  const entries: OrderListEntry[] = []
  let current = page
  for (;;) {
    const { orders, meta } = await fetchOrders(current, status, search)
    entries.push(...orders.filter(match))
    const nextPage = meta.current_page < meta.last_page ? meta.current_page + 1 : null
    if (entries.length >= wanted || nextPage === null) {
      return { entries, nextPage }
    }
    current = nextPage
  }
}

export interface Labelled<T extends string> {
  value: T
  label: string
}

export type ShipmentStage =
  'in_transit' | 'received' | 'settled' | 'cancelled' | 'on_hold' | 'refunded'
export type ReturnType = 'return' | 'not_received'
export type ReturnReason = 'broken' | 'wrong_part' | 'not_as_described' | 'other'

/** The return form's wording of each reason (`returns.form.reasons.<key>`): the design's. */
export const RETURN_REASON_KEYS: Readonly<Record<ReturnReason, string>> = {
  broken: 'damaged',
  wrong_part: 'wrongPart',
  not_as_described: 'notAsDescribed',
  other: 'other',
}

/** The return form's wording of each type (`returns.form.types.<key>`). */
const RETURN_TYPE_KEYS: Readonly<Record<ReturnType, string>> = {
  return: 'return',
  not_received: 'notReceived',
}

export interface ApiReturnRequest {
  reference: string
  type: Labelled<ReturnType>
  reason: Labelled<ReturnReason> | null
  note: string | null
  quantity: number
  status: Labelled<'open' | 'accepted' | 'rejected'>
  decision_reason: string | null
  refunded: string | null
  created_at: string
  decided_at: string | null
  photos: Array<{ id: number; name: string; mime: string; url: string }>
}

/** A return in the trader's list (spec 023 §10): the request with its order, item and part. */
export interface ApiReturnListEntry extends ApiReturnRequest {
  order_reference: string
  /** When the order was placed (the orders list's `requested_at`); not sent by every API yet. */
  order_requested_at?: string | null
  order_item_id: number
  label: string
  part: OrderPart
}

/** Every return request of the trader, from all orders, newest first, 20 per page. */
export function fetchReturns(page = 1): Promise<{ returns: ApiReturnListEntry[]; meta: PageMeta }> {
  return api<{ returns: ApiReturnListEntry[]; meta: PageMeta }>('returns', { query: { page } })
}

export interface ShipmentItem {
  order_item_id: number
  label: string
  part: OrderPart
  quantity: number
  refundable_quantity: number
  stage: Labelled<ShipmentStage>
  paid_at: string
  receipt_due_at: string
  received_at: string | null
  return_due_at: string | null
  settled_at: string | null
  can_request_return: boolean
  return_requests: ApiReturnRequest[]
}

export interface OrderShipments {
  order_reference: string
  return_policy: string | null
  photo_limits: { count: number; kb: number; types: string[] }
  /**
   * The whole order's stage (spec 023 §3): its least advanced working item, else `refunded` or
   * `cancelled` once every item is done; `null` before any payment, absent on older servers.
   */
  stage?: Labelled<ShipmentStage> | null
  /** The paid items, in the order's item order. */
  items: ShipmentItem[]
}

export function fetchShipments(reference: string): Promise<OrderShipments> {
  return api<OrderShipments>(`orders/${encodeURIComponent(reference)}/shipments`)
}

/**
 * A return («إرجاع») or a shipment that never came («لم تصل») for one paid item. `201` with the
 * request (`open`). Errors: `422` `return_period_closed`, `return_already_open`,
 * `quantity_exceeds_refundable`, validation on `type`, `reason`, `note`, `quantity`, `photos`.
 */
export function openReturn(
  orderReference: string,
  itemId: number,
  request: {
    type: ReturnType
    reason: ReturnReason | null
    note: string
    quantity: number
    photos: File[]
  },
): Promise<ApiEnvelope<ApiReturnRequest>> {
  const form = new FormData()
  form.append('type', request.type)
  if (request.reason) {
    form.append('reason', request.reason)
  }
  if (request.note.trim()) {
    form.append('note', request.note.trim())
  }
  form.append('quantity', String(request.quantity))
  for (const photo of request.photos) {
    form.append('photos[]', photo)
  }
  return apiEnvelope<ApiReturnRequest>(
    `orders/${encodeURIComponent(orderReference)}/items/${itemId}/returns`,
    { method: 'POST', body: form },
  )
}

export interface OrderInvoice {
  reference: string
  type: Labelled<'invoice' | 'credit_note'>
  number: string
  status: Labelled<string>
  issued_at: string | null
  subtotal: string
  vat: string
  total: string
  related: { reference: string; number: string } | null
  document_url: string | null
  /**
   * Where `document_url` leads (spec 023 §5): `provider`, the accounting system's own page, opened
   * as is; `file`, a PDF we serve, read with the token; `null` while there is none. Absent on
   * older servers, whose `document_url` is ours.
   */
  document_source?: 'provider' | 'file' | null
}

/** The order's tax invoices and credit notes, newest first. */
export function fetchOrderInvoices(
  reference: string,
): Promise<{ order_reference: string; invoices: OrderInvoice[] }> {
  return api<{ order_reference: string; invoices: OrderInvoice[] }>(
    `orders/${encodeURIComponent(reference)}/invoices`,
  )
}

/** The tax invoice to open from an order: the latest one that has a document. */
export function latestInvoice(invoices: OrderInvoice[]): OrderInvoice | undefined {
  return invoices.find((invoice) => invoice.type.value === 'invoice' && invoice.document_url)
}

type DateFormatter = (value: string | null | undefined) => string

/** Items that will not be paid: they leave the totals. */
function isDropped(item: OrderItem): boolean {
  return item.status === 'unavailable' || item.status === 'lapsed'
}

/**
 * One supplier's items, as the orders list shows them: what the trader can do next decides the
 * status, payable items first. Items that lapsed only («سقط التأكيد») have no design state:
 * `other`, shown with the API's label.
 */
export function sellerStatus(items: Array<Pick<OrderItem, 'status'>>): UiOrderStatus {
  const has = (status: OrderItemStatus) => items.some((item) => item.status === status)
  if (has('available')) {
    return 'awaitingPayment'
  }
  if (has('awaiting')) {
    return 'awaitingAvailability'
  }
  if (has('paying')) {
    return 'awaitingPaymentConfirmation'
  }
  if (has('paid')) {
    return 'paid'
  }
  return has('unavailable') ? 'quantityUnavailable' : 'other'
}

/**
 * A line of a seller's request, as a compact row: its line total, so the lines add up to the
 * seller's total as in the design.
 */
export function toUiOrderItem(item: OrderItem): UiOrderItem {
  return {
    id: String(item.id),
    title: item.part.name,
    partNumber: item.part.number,
    ...partDetails(item.part),
    quantity: item.quantity,
    price: amount(item.line_total),
    statusLabel: isDropped(item) ? item.status_label : undefined,
  }
}

/** Groups the flat item list by «المورد N», numbered order. */
function bySupplier<T extends { label: string }>(items: T[]): Array<{ label: string; items: T[] }> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    groups.set(item.label, [...(groups.get(item.label) ?? []), item])
  }
  return [...groups.entries()]
    .map(([label, entries]) => ({ label, items: entries }))
    .sort((a, b) => supplierNumber(a.label) - supplierNumber(b.label))
}

/**
 * The status of items waiting for their payment's confirmation, once that payment needs the
 * trader again (`issue`, C-262): a rejected receipt or a short transfer, with «اعادة الدفع».
 */
export function withIssue(
  status: UiOrderStatus,
  items: Array<Pick<OrderItem, 'id'>>,
  issue: PaymentIssue | null | undefined,
): Pick<SellerOrder, 'status' | 'retryPayment'> {
  const held = issue && items.some((item) => issue.itemIds.includes(item.id))
  return status === 'awaitingPaymentConfirmation' && issue && held
    ? { status: issue.status, retryPayment: issue.payment }
    : { status }
}

/**
 * `formatDeadline` gives each seller's payment deadline; `issue`, the latest payment's trouble.
 * Items the trader cancelled are gone, as the design's «حذف الطلب» removes them; a seller left
 * with none is not shown. Dropped items leave the total, unless all of them were dropped: the
 * design then still shows the group's amount.
 */
export function toSellerOrders(
  order: Order,
  formatDeadline: DateFormatter,
  issue?: PaymentIssue | null,
): SellerOrder[] {
  const kept = order.items.filter((item) => item.status !== 'cancelled')
  return bySupplier(kept).map(({ label, items }) => {
    const deadlines = items
      .filter((item) => item.status === 'available' && item.payment_deadline_at)
      .map((item) => item.payment_deadline_at as string)
      .sort()
    const payable = items.filter((item) => !isDropped(item))
    const status = sellerStatus(items)
    return {
      id: `${order.reference}:${label}`,
      seller: label,
      position: supplierNumber(label),
      ...withIssue(status, items, issue),
      statusLabel: status === 'other' ? items[0]?.status_label : undefined,
      total: roundMoney(
        (payable.length ? payable : items).reduce((sum, item) => sum + amount(item.line_total), 0),
      ),
      paymentDeadline: deadlines[0] ? formatDeadline(deadlines[0]) : undefined,
      cancellable: items.filter((item) => item.can_cancel).map((item) => item.id),
      items: items.map(toUiOrderItem),
    }
  })
}

/** `formatDeadline` gives the sellers' payment deadlines (the date format by default). */
export function toOrderRequest(
  order: Order,
  formatDate: DateFormatter,
  formatDeadline: DateFormatter = formatDate,
  issue?: PaymentIssue | null,
): OrderRequest {
  return {
    id: order.reference,
    number: order.reference,
    date: formatDate(order.requested_at),
    sellers: toSellerOrders(order, formatDeadline, issue),
  }
}

/** Only an order with items in a payment can have a payment issue: the others are not asked. */
export function awaitsPayment(order: Pick<Order, 'items'>): boolean {
  return order.items.some((item) => item.status === 'paying')
}

const RETURN_STATUS: Record<ApiReturnRequest['status']['value'], ReturnRequest['status']> = {
  open: 'underReview',
  accepted: 'refunded',
  rejected: 'rejected',
}

/** `<prefix>.<key>` of `value`, when `keys` has one. */
function formKey(keys: Readonly<Record<string, string>>, prefix: string, value: string) {
  return Object.hasOwn(keys, value) ? `${prefix}.${keys[value]}` : undefined
}

export function toReturnRequest(
  request: ApiReturnRequest,
  item: Pick<ShipmentItem, 'part'>,
  order: { reference: string; requestedAt?: string | null },
  formatDate: DateFormatter,
): ReturnRequest {
  return {
    id: request.reference,
    orderId: order.reference,
    orderNumber: order.reference,
    // «تاريخ الطلب» is the order's date (owner's decision 7); the request's own date stands in
    // until the API sends the order's.
    date: formatDate(order.requestedAt ?? request.created_at),
    // The design names all three («تحت المراجعة», «تم الرفض», «تم استرجاع الطلب»).
    status: RETURN_STATUS[request.status.value],
    part: `${item.part.name} · ${item.part.number}`,
    // The form's wording, as the trader picked it; without a reason («لم تصل»), the type's.
    reasonKey: request.reason
      ? formKey(RETURN_REASON_KEYS, 'returns.form.reasons', request.reason.value)
      : formKey(RETURN_TYPE_KEYS, 'returns.form.types', request.type.value),
    reason: request.reason?.label ?? request.type.label,
    notes: request.note ?? '',
    rejectionReason: request.decision_reason ?? undefined,
    photos: request.photos.map((photo) => ({ url: photo.url, name: photo.name, mime: photo.mime })),
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}
