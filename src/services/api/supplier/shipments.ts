import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiEnvelope } from '@/services/api/supplier/client'
import type { PageMeta } from '@/services/api/types'

/**
 * The supplier's shipments (spec 011 §2, 015 §6): what a trader paid for from this supplier in one
 * payment, so two payments of one order are two shipments. `number` is the order's reference.
 * Newest first, 20 a page. An active account is enough (no `supplier.terms`).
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
}

export interface ShipmentItem {
  id: number
  part: { number: string; name: string }
  quantity: number
  /** The supplier's net price, never the trader's: riyals as text («950.00»). */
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

/** `stage` keeps the shipments with at least one item in it; another value is a `422`. */
export function fetchShipments(page = 1, stage?: ShipmentStage): Promise<ShipmentPage> {
  return supplierApi<ShipmentPage>('shipments', { query: stage ? { page, stage } : { page } })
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

/** The stages of items still under way, earliest first. */
const LIVE_STAGES: readonly ShipmentStage[] = ['on_hold', 'in_transit', 'received', 'settled']

/**
 * The shipment's stage as a whole, as the trader's order reads it (spec 023 §3): the earliest stage
 * among its live items; with none live, refunded if an item was, cancelled otherwise. It carries
 * the API's label.
 */
export function shipmentStage(items: ShipmentItem[]): Labelled<ShipmentStage> | null {
  for (const value of [...LIVE_STAGES, 'refunded', 'cancelled'] as const) {
    const item = items.find((entry) => entry.stage.value === value)
    if (item) {
      return item.stage
    }
  }
  return null
}
