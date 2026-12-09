import type { ApiEnvelope } from '@/services/api/client'
import {
  orderListQuery,
  type SupplierOrderFilters,
  type SupplierOrderPart,
} from '@/services/api/supplier/availability'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/**
 * The supplier's shipments (spec 011 §2, 015 §6, 025 §7): what a trader paid for from this
 * supplier in one payment, so two payments of one order are two shipments. `number` is the order's
 * reference. Newest first, 20 a page. An active account is enough (no `supplier.terms`).
 */

/** An item's stage after payment (011 §المراحل). */
export type ShipmentStage =
  'in_transit' | 'received' | 'settled' | 'cancelled' | 'on_hold' | 'refunded'

export interface Labelled<T extends string> {
  value: T
  label: string
}

export interface ShipmentSummary {
  id: number
  number: string
  paid_at: string
  /** The last moment to ship and to report an item out of stock. */
  receipt_due_at: string
  items_count: number
  has_in_transit_items: boolean
  /** The supplier's price × quantity over the shipment's items, before VAT («450.00»). */
  total: string
  /**
   * The shipment as a whole, as the trader's order reads it (023 §3): the earliest stage among its
   * live items (on hold → in transit → received → settled); with none live, refunded if an item
   * was, cancelled otherwise.
   */
  stage: Labelled<ShipmentStage> | null
}

export interface ShipmentItem {
  id: number
  part: SupplierOrderPart
  quantity: number
  /** The supplier's price before VAT, for one piece and for the line (025 §7): «950.00». */
  unit_price: string
  line_total: string
  /** The supplier's net (after the commission), never the trader's price. */
  unit_net: string
  line_net: string
  stage: Labelled<ShipmentStage>
  /** On a cancelled item: `out_of_stock`, `supplier_suspended`, `admin_cancel`… (the list may grow). */
  cancel_cause: Labelled<string> | null
  can_report_out_of_stock: boolean
}

export interface Shipment extends ShipmentSummary {
  /** The trader's shipping details as they were at payment (D-2, C-179). */
  shipping: {
    organization_name: string
    trader_name: string
    phone: string
    city: string
    address: string
  }
  items: ShipmentItem[]
}

export interface ShipmentPage {
  shipments: ShipmentSummary[]
  meta: PageMeta
}

export interface ShipmentFilters extends SupplierOrderFilters {
  /** Keeps the shipments with at least one item in it; another value is a `422`. */
  stage?: ShipmentStage
}

/** `newest` / `oldest` go by the payment, `highest` by the total. */
export function fetchShipments(
  page = 1,
  { stage, ...filters }: ShipmentFilters = {},
): Promise<ShipmentPage> {
  return supplierApi<ShipmentPage>('shipments', {
    query: { ...orderListQuery(page, filters), stage },
  })
}

/** Another supplier's shipment, or none: `404` «الشحنة غير موجودة.». */
export function fetchShipment(id: number): Promise<Shipment> {
  return supplierApi<Shipment>(`shipments/${id}`)
}

/**
 * Reports a whole item out of stock, within the receipt period only (`can_report_out_of_stock`,
 * C-171). Final: the item is cancelled, the trader refunded and told, the offer's quantity cleared
 * (C-268). `200` with the shipment as it now is; `422` `not_in_transit` or `receipt_period_over`.
 * The design has no control for it yet: where it goes is the owner's call.
 */
export function reportOutOfStock(
  shipmentId: number,
  itemId: number,
): Promise<ApiEnvelope<Shipment>> {
  return supplierApiEnvelope<Shipment>(`shipments/${shipmentId}/items/${itemId}/out-of-stock`, {
    method: 'POST',
  })
}
