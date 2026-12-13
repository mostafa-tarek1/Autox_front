import type {
  AvailabilityItemStatus,
  AvailabilityRequest,
  AvailabilityRequestItem,
  AvailabilityRequestSummary,
  SupplierOrderPart,
  SupplierOrderSort,
} from '@/services/api/supplier/availability'
import type {
  Labelled,
  Shipment,
  ShipmentStage,
  ShipmentSummary,
} from '@/services/api/supplier/shipments'
import { i18n, type AppLocale } from '@/plugins/i18n'
import { amount, type PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

export type { SupplierOrderSort } from '@/services/api/supplier/availability'

/**
 * The home's orders (Figma "الطلبات" 754:15572) from two lists of the API: availability requests
 * before payment (spec 008 §2, 025 §6) and shipments after it (011 §2, 025 §7). There is no single
 * orders resource.
 */

/** Supplier-side order states, in the order they appear on the "الرئيسية" frame. */
export type SupplierOrderStatus =
  | 'awaitingResponse'
  | 'awaitingPayment'
  | 'awaitingTransferConfirmation'
  | 'paidReadyToShip'
  | 'inDeliveryPeriod'
  | 'inReturnPeriod'
  | 'returnRequested'
  | 'returned'
  | 'returnRejected'
  | 'cancelled'

/** The four tiles; `null` shows «—» (not read yet, or the read failed). */
export interface DashboardStatsData {
  ordersCount: number | null
  totalSales: number | null
  withdrawableBalance: number | null
  pendingBalance: number | null
}

export const unknownStats: DashboardStatsData = {
  ordersCount: null,
  totalSales: null,
  withdrawableBalance: null,
  pendingBalance: null,
}

export interface SupplierOrder {
  /** Unique across both lists (`request-9`, `shipment-9`). */
  key: string
  source: 'request' | 'shipment'
  id: number
  /** The order's reference («3EHMP66ZQ7»). */
  number: string
  /** ISO instant: the request's arrival, the shipment's payment. */
  date: string | null
  /** The supplier's price × quantity over its items, before VAT. */
  total: number | null
  /** The design's state, or `null` when it has none for the API's (`statusLabel` then). */
  status: SupplierOrderStatus | null
  /** The API's own label, shown for a state the design does not draw. */
  statusLabel: string | null
  /**
   * The design's «الغاء»: an availability request the supplier may still call off before payment,
   * as the API says (`can_cancel`, 025 §15). A paid order (a shipment) is never called off here.
   */
  cancellable: boolean
}

export interface SupplierOrderItem {
  id: number
  name: string
  partNumber: string
  /** The part's attributes (025 أساسيات), each `null` when the part is not classified. */
  type: PartType | null
  brand: string | null
  brandLogo: string | null
  origin: string | null
  quantity: number
  /** The line at the supplier's price before VAT (`line_total`). */
  price: number
  /** Set for an item out of the order's way: cancelled, refunded, unavailable… */
  statusLabel: string | null
}

export interface SupplierOrderDetails extends SupplierOrder {
  items: SupplierOrderItem[]
  /** The trader's shipping details, sent for paid orders only (C-179). */
  customer: { name: string; phone: string; address: string } | null
  /** An availability request still waiting for this supplier's answer, before its deadline. */
  canReply: boolean
  /** Until when it can be answered (ISO), while it can. */
  replyBy: string | null
}

type StatusFields = Pick<SupplierOrder, 'status' | 'statusLabel'>

/**
 * awaiting_reply → «بانتظار ردك»; replied and still payable → «بانتظار الدفع» (the API's
 * `awaiting_payment`; an older server's list has only the payment deadline to go by); expired or
 * called off by the trader → «تم الالغاء». Any other reply (nothing available, paid, lapsed or
 * called off by the supplier) keeps the API's label.
 */
function requestStatus(request: AvailabilityRequestSummary, now: Date): StatusFields {
  const label = request.status_label
  switch (request.status) {
    case 'awaiting_reply':
      return { status: 'awaitingResponse', statusLabel: label }
    case 'replied': {
      const deadline = request.payment_deadline_at ? new Date(request.payment_deadline_at) : null
      const awaitingPayment =
        request.awaiting_payment ?? (deadline !== null && deadline.getTime() > now.getTime())
      return awaitingPayment
        ? { status: 'awaitingPayment', statusLabel: label }
        : { status: null, statusLabel: label }
    }
    case 'expired':
    case 'cancelled':
      return { status: 'cancelled', statusLabel: label }
    default:
      return { status: null, statusLabel: label }
  }
}

/** The design's state for a shipment's stage; on hold and settled have none. */
const STAGE_STATUS: Partial<Record<ShipmentStage, SupplierOrderStatus>> = {
  // No shipping step in the API (C-126): in transit is the receipt period («في مدة الاستلام»).
  in_transit: 'inDeliveryPeriod',
  received: 'inReturnPeriod',
  refunded: 'returned',
  cancelled: 'cancelled',
}

/** The shipment's stage as the API gives it (025 §7), as the design's state or its label. */
function stageStatus(stage: Labelled<ShipmentStage> | null): StatusFields {
  return {
    status: stage ? (STAGE_STATUS[stage.value] ?? null) : null,
    statusLabel: stage?.label ?? null,
  }
}

export function fromRequest(request: AvailabilityRequestSummary, now: Date): SupplierOrder {
  return {
    key: `request-${request.id}`,
    source: 'request',
    id: request.id,
    number: request.number,
    date: request.created_at,
    total: amount(request.total),
    ...requestStatus(request, now),
    cancellable: request.can_cancel === true,
  }
}

export function fromShipment(shipment: ShipmentSummary): SupplierOrder {
  return {
    key: `shipment-${shipment.id}`,
    source: 'shipment',
    id: shipment.id,
    number: shipment.number,
    date: shipment.paid_at,
    total: amount(shipment.total),
    ...stageStatus(shipment.stage),
    cancellable: false,
  }
}

/** Earliest first for `oldest`, highest total first for `highest`, newest first otherwise. */
function compareOrders(
  sort: SupplierOrderSort | null,
): (a: SupplierOrder, b: SupplierOrder) => number {
  if (sort === 'highest') {
    return (a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity)
  }
  const time = (order: SupplierOrder): number => (order.date ? Date.parse(order.date) : 0)
  return sort === 'oldest' ? (a, b) => time(a) - time(b) : (a, b) => time(b) - time(a)
}

/**
 * One page of the home's orders from a page of each list. An order that was paid is a shipment
 * from then on: its availability request (now «ردّ المورد», past its payment deadline) is left out
 * when the shipment is on the same page, so an order shows once. The rows then follow the sort
 * across both lists instead of the requests first.
 */
export function mergeOrders(
  requests: readonly SupplierOrder[],
  shipments: readonly SupplierOrder[],
  sort: SupplierOrderSort | null,
): SupplierOrder[] {
  const paid = new Set(shipments.map((shipment) => shipment.number))
  return [...requests.filter((request) => !paid.has(request.number)), ...shipments].sort(
    compareOrders(sort),
  )
}

/** What an item row shows of its part. */
function partFields(
  part: SupplierOrderPart,
): Pick<SupplierOrderItem, 'name' | 'partNumber' | 'type' | 'brand' | 'brandLogo' | 'origin'> {
  return {
    name: part.name,
    partNumber: part.number,
    type: part.type,
    brand: part.brand,
    brandLogo: part.brand_logo,
    origin: part.origin,
  }
}

/** Items the trader gets nothing more of: shown with their state, as on the trader's orders. */
const DROPPED_REQUEST_ITEMS: readonly AvailabilityItemStatus[] = [
  'unavailable',
  'lapsed',
  'cancelled',
]

/** A part of an availability request, in the dashboard's drawer or on its WhatsApp link page. */
export function requestItem(item: AvailabilityRequestItem): SupplierOrderItem {
  return {
    id: item.id,
    ...partFields(item.part),
    quantity: item.quantity,
    price: amount(item.line_total),
    statusLabel: DROPPED_REQUEST_ITEMS.includes(item.status) ? item.status_label : null,
  }
}

/** The parts a trader can still pay for: answered available, or in a payment. */
const PAYABLE_ITEMS: readonly AvailabilityItemStatus[] = ['available', 'paying']

/**
 * The order the drawer shows. Without the API's `awaiting_payment` (an older server), its parts
 * tell what the deadline cannot: once none is left to pay for (the supplier called it off and they
 * lapsed, 025 §15), it is no longer «بانتظار الدفع»; the API's label then.
 */
export function requestDetails(request: AvailabilityRequest, now: Date): SupplierOrderDetails {
  const order = fromRequest(request, now)
  const nothingToPay =
    order.status === 'awaitingPayment' &&
    request.awaiting_payment === undefined &&
    !request.items.some((item) => PAYABLE_ITEMS.includes(item.status))
  return {
    ...order,
    ...(nothingToPay ? { status: null } : {}),
    items: request.items.map(requestItem),
    customer: null,
    canReply: request.can_reply,
    replyBy: request.can_reply ? request.response_deadline_at : null,
  }
}

/** Items not to ship (cancelled, on hold) or taken back (refunded) show their stage. */
const FLAGGED_STAGES: readonly ShipmentStage[] = ['cancelled', 'on_hold', 'refunded']

/** Between an address's parts: the Arabic comma in Arabic and Urdu, the Latin one in English. */
const ADDRESS_SEPARATORS: Readonly<Record<AppLocale, string>> = { ar: '، ', en: ', ', ur: '، ' }

/** `locale`: the language the address is shown in, the UI's by default (the API's labels' too). */
export function shipmentDetails(
  shipment: Shipment,
  locale = i18n.global.locale.value as AppLocale,
): SupplierOrderDetails {
  const { shipping } = shipment
  return {
    ...fromShipment(shipment),
    items: shipment.items.map((item) => ({
      id: item.id,
      ...partFields(item.part),
      quantity: item.quantity,
      price: amount(item.line_total),
      statusLabel: FLAGGED_STAGES.includes(item.stage.value) ? item.stage.label : null,
    })),
    customer: {
      name: shipping.trader_name,
      phone: shipping.phone,
      address: [shipping.address, shipping.city].filter(Boolean).join(ADDRESS_SEPARATORS[locale]),
    },
    canReply: false,
    replyBy: null,
  }
}

export const SUPPLIER_ORDER_SORTS: readonly SupplierOrderSort[] = ['newest', 'oldest', 'highest']

/**
 * Page N of one list, searched and sorted by the API. A page past the list's end, as its last
 * reply (`known`) gave it, is not asked for: `null`.
 */
export function readPage<T>(
  fetchPage: (page: number) => Promise<T>,
  page: number,
  known: PageMeta | null,
): Promise<T | null> {
  return known && page > known.last_page ? Promise.resolve(null) : fetchPage(page)
}
