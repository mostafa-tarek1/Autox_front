import type {
  AvailabilityItemStatus,
  AvailabilityRequest,
  AvailabilityRequestSummary,
} from '@/services/api/supplier/availability'
import {
  shipmentStage,
  type Shipment,
  type ShipmentStage,
  type ShipmentSummary,
} from '@/services/api/supplier/shipments'
import { amount, type PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * The home's orders (Figma "الطلبات" 754:15572) from two lists of the API: availability requests
 * before payment (spec 008 §2) and shipments after it (011 §2). There is no single orders resource.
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

/** The four tiles; `null` shows «—» (not sent by the API, or not read yet). */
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
  /** ISO instant: the payment for a shipment; a request has no date in the API. */
  date: string | null
  /** No list or detail sends an order total yet. */
  total: number | null
  /** The design's state, or `null` when it has none for the API's (`statusLabel` then). */
  status: SupplierOrderStatus | null
  /** The API's own label, shown for a state the design does not draw. */
  statusLabel: string | null
  /** No supplier endpoint cancels an order: the design's «الغاء» waits for the owner's decision. */
  cancellable: boolean
}

export interface SupplierOrderItem {
  id: number
  name: string
  partNumber: string
  /** The supplier's endpoints send the part's number and name only. */
  type: PartType | null
  countryId: string | null
  quantity: number
  /** The line's net amount (shipments); a request has no price. */
  price: number | null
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
 * awaiting_reply → «بانتظار ردك»; replied with an item available → «بانتظار الدفع» until the
 * payment deadline; expired or called off by the trader → «تم الالغاء». A reply with nothing
 * available, or one whose deadline passed (paid or lapsed: the list does not say), keeps the
 * API's label.
 */
function requestStatus(request: AvailabilityRequestSummary, now: Date): StatusFields {
  const label = request.status_label
  switch (request.status) {
    case 'awaiting_reply':
      return { status: 'awaitingResponse', statusLabel: label }
    case 'replied': {
      const deadline = request.payment_deadline_at ? new Date(request.payment_deadline_at) : null
      return deadline && deadline.getTime() > now.getTime()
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

export function fromRequest(request: AvailabilityRequestSummary, now: Date): SupplierOrder {
  return {
    key: `request-${request.id}`,
    source: 'request',
    id: request.id,
    number: request.number,
    date: null,
    total: null,
    ...requestStatus(request, now),
    cancellable: false,
  }
}

/** The list says only whether an item is in transit; the other stages need the details. */
export function fromShipment(shipment: ShipmentSummary): SupplierOrder {
  return {
    key: `shipment-${shipment.id}`,
    source: 'shipment',
    id: shipment.id,
    number: shipment.number,
    date: shipment.paid_at,
    total: null,
    status: shipment.has_in_transit_items ? 'inDeliveryPeriod' : null,
    statusLabel: null,
    cancellable: false,
  }
}

/** Items the trader gets nothing more of: shown with their state, as on the trader's orders. */
const DROPPED_REQUEST_ITEMS: readonly AvailabilityItemStatus[] = [
  'unavailable',
  'lapsed',
  'cancelled',
]

export function requestDetails(request: AvailabilityRequest, now: Date): SupplierOrderDetails {
  return {
    ...fromRequest(request, now),
    items: request.items.map((item) => ({
      id: item.id,
      name: item.part.name,
      partNumber: item.part.number,
      type: null,
      countryId: null,
      quantity: item.quantity,
      price: null,
      statusLabel: DROPPED_REQUEST_ITEMS.includes(item.status) ? item.status_label : null,
    })),
    customer: null,
    canReply: request.can_reply,
    replyBy: request.can_reply ? request.response_deadline_at : null,
  }
}

/** Items not to ship (cancelled, on hold) or taken back (refunded) show their stage. */
const FLAGGED_STAGES: readonly ShipmentStage[] = ['cancelled', 'on_hold', 'refunded']

/**
 * The total stays unknown: the lines are net amounts at payment and a partial refund does not show
 * on them, so adding them up could overstate it.
 */
export function shipmentDetails(shipment: Shipment): SupplierOrderDetails {
  const stage = shipmentStage(shipment.items)
  const { shipping } = shipment
  return {
    ...fromShipment(shipment),
    status: stage ? (STAGE_STATUS[stage.value] ?? null) : null,
    statusLabel: stage?.label ?? null,
    items: shipment.items.map((item) => ({
      id: item.id,
      name: item.part.name,
      partNumber: item.part.number,
      type: null,
      countryId: null,
      quantity: item.quantity,
      price: amount(item.line_net),
      statusLabel: FLAGGED_STAGES.includes(item.stage.value) ? item.stage.label : null,
    })),
    customer: {
      name: shipping.trader_name,
      phone: shipping.phone,
      address: [shipping.address, shipping.city].filter(Boolean).join('، '),
    },
    canReply: false,
    replyBy: null,
  }
}

export type SupplierOrderSort = 'newest' | 'oldest' | 'highest'

export const SUPPLIER_ORDER_SORTS: readonly SupplierOrderSort[] = ['newest', 'oldest', 'highest']

/**
 * The page of one list in the table's order. Newest first is the API's own order. «الأقدم» reads
 * the list's pages from the last one back (each turned around in {@link pageRows}), which needs its
 * page count: `known`, or a first read of page 1. `null` past the list's end.
 */
export async function readPage<T extends { meta: PageMeta }>(
  fetchPage: (page: number) => Promise<T>,
  page: number,
  known: PageMeta | null,
  oldest: boolean,
): Promise<T | null> {
  if (!oldest) {
    return known && page > known.last_page ? null : fetchPage(page)
  }
  const meta = known ?? (await fetchPage(1)).meta
  const target = meta.last_page - page + 1
  return target >= 1 ? fetchPage(target) : null
}

/** A page's rows in the table's order: the API's newest first, or turned around for «الأقدم». */
export function pageRows(rows: SupplierOrder[], oldest: boolean): SupplierOrder[] {
  return oldest ? [...rows].reverse() : rows
}

/**
 * What the table shows of the page: the rows whose number holds the search (no supplier list takes
 * `search`), highest total first for «الأعلى قيمة» (no list sends a total yet, so the order stays).
 */
export function visibleOrders(
  rows: SupplierOrder[],
  search: string,
  sort: SupplierOrderSort | null,
): SupplierOrder[] {
  const term = search.trim().replace(/^#/, '').toUpperCase()
  const kept = term ? rows.filter((row) => row.number.toUpperCase().includes(term)) : [...rows]
  if (sort === 'highest') {
    kept.sort((a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity) || 0)
  }
  return kept
}
