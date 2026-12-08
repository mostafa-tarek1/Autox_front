import type {
  OrderItem as UiOrderItem,
  OrderRequest,
  OrderStatus as UiOrderStatus,
  ReturnRequest,
  SellerOrder,
  Shipment,
} from '@/components/orders/types'
import { api, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import { amount, supplierNumber, type Money, type PageMeta } from '@/services/api/types'

/**
 * Orders, their checkout, shipments, returns and invoices (specs 008, 009, 010, 011, 014, 020). A
 * `reference` is 10 characters. The trader never sees a supplier: items carry «المورد N» only.
 */

export type OrderItemStatus =
  'awaiting' | 'available' | 'unavailable' | 'lapsed' | 'paying' | 'paid'

export interface OrderItem {
  id: number
  label: string
  part: { id: number; number: string; name: string }
  quantity: number
  unit_price: Money
  line_total: string
  status: OrderItemStatus
  status_label: string
  /** Set only while the item is `available`. */
  payment_deadline_at: string | null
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

export function fetchOrder(reference: string): Promise<Order> {
  return api<Order>(`orders/${encodeURIComponent(reference)}`)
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
}

/** 20 per page, newest first. There is no status filter. */
export function fetchOrders(page = 1): Promise<{ orders: OrderListEntry[]; meta: PageMeta }> {
  return api<{ orders: OrderListEntry[]; meta: PageMeta }>('orders', { query: { page } })
}

/**
 * Reads `GET orders` pages from `page` on and keeps the rows `match` accepts, until `wanted` rows
 * are found or the pages end. The list has no status filter and no items (an API gap): the
 * «current» and «finished» tabs filter here, and each order's page is read for its items.
 */
export async function collectOrders(
  page: number,
  wanted: number,
  match: (entry: OrderListEntry) => boolean,
): Promise<{ entries: OrderListEntry[]; nextPage: number | null }> {
  const entries: OrderListEntry[] = []
  let current = page
  for (;;) {
    const { orders, meta } = await fetchOrders(current)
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

export interface ShipmentItem {
  order_item_id: number
  label: string
  part: { id: number; number: string; name: string }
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
 * One supplier's items, as the orders list and the order page show them: what the trader can do
 * next decides the status, payable items first.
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
  return 'quantityUnavailable'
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

/** `formatDeadline` gives each seller's payment deadline. */
export function toSellerOrders(order: Order, formatDeadline: DateFormatter): SellerOrder[] {
  return bySupplier(order.items).map(({ label, items }) => {
    const deadlines = items
      .filter((item) => item.status === 'available' && item.payment_deadline_at)
      .map((item) => item.payment_deadline_at as string)
      .sort()
    return {
      id: `${order.reference}:${label}`,
      seller: label,
      position: supplierNumber(label),
      status: sellerStatus(items),
      total: roundMoney(
        items
          .filter((item) => !isDropped(item))
          .reduce((sum, item) => sum + amount(item.line_total), 0),
      ),
      paymentDeadline: deadlines[0] ? formatDeadline(deadlines[0]) : undefined,
      items: items.map(toUiOrderItem),
    }
  })
}

/** `formatDeadline` gives the sellers' payment deadlines (the date format by default). */
export function toOrderRequest(
  order: Order,
  formatDate: DateFormatter,
  formatDeadline: DateFormatter = formatDate,
): OrderRequest {
  return {
    id: order.reference,
    number: order.reference,
    date: formatDate(order.requested_at),
    sellers: toSellerOrders(order, formatDeadline),
  }
}

/**
 * A paid item's stage as a status chip, in the closest style. The stages the design names
 * («التجهيز والشحن», «تم التوصيل») use its wording; the others keep the API's label.
 */
const DESIGN_STAGES: readonly ShipmentStage[] = ['in_transit', 'received', 'settled']

const STAGE_STATUS: Record<ShipmentStage, UiOrderStatus> = {
  in_transit: 'shipping',
  received: 'delivered',
  settled: 'completed',
  cancelled: 'quantityUnavailable',
  on_hold: 'awaitingAvailability',
  refunded: 'paid',
}

/**
 * One supplier's paid items as a shipment («الشحنة N», numbered in supplier order). Its stage is
 * that of its least advanced item.
 */
export function toShipments(order: Order, shipments: OrderShipments): Shipment[] {
  const byId = new Map(order.items.map((item) => [item.id, item]))
  return bySupplier(shipments.items).map(({ label, items }, index) => {
    const leading = items.find((item) => item.stage.value === 'in_transit') ?? items[0]!
    return {
      id: label,
      // «الشحنة 1», «الشحنة 2»… in supplier order.
      number: index + 1,
      label,
      status: STAGE_STATUS[leading.stage.value],
      statusLabel: DESIGN_STAGES.includes(leading.stage.value) ? undefined : leading.stage.label,
      canRequestReturn: items.some((item) => item.can_request_return),
      items: items.map((item) => {
        const orderItem = byId.get(item.order_item_id)
        return {
          id: String(item.order_item_id),
          title: item.part.name,
          partNumber: item.part.number,
          quantity: item.quantity,
          price: orderItem ? amount(orderItem.unit_price.total) : 0,
          // The shipment shows its stage; a line says its own only when it differs.
          statusLabel: item.stage.value === leading.stage.value ? undefined : item.stage.label,
        }
      }),
    }
  })
}

const RETURN_STATUS: Record<ApiReturnRequest['status']['value'], ReturnRequest['status']> = {
  open: 'underReview',
  accepted: 'refunded',
  rejected: 'rejected',
}

export function toReturnRequest(
  request: ApiReturnRequest,
  item: Pick<ShipmentItem, 'part'>,
  orderReference: string,
  formatDate: DateFormatter,
): ReturnRequest {
  return {
    id: request.reference,
    orderId: orderReference,
    orderNumber: orderReference,
    date: formatDate(request.created_at),
    // The design names all three («تحت المراجعة», «تم الرفض», «تم استرجاع الطلب»).
    status: RETURN_STATUS[request.status.value],
    part: `${item.part.name} · ${item.part.number}`,
    reason: request.reason?.label ?? request.type.label,
    notes: request.note ?? '',
    rejectionReason: request.decision_reason ?? undefined,
    photos: request.photos.map((photo) => ({ url: photo.url, name: photo.name, mime: photo.mime })),
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}
