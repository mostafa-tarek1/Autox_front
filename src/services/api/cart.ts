import type { CartItem } from '@/components/shop/types'
import { api } from '@/services/api/client'
import type { Order } from '@/services/api/orders'
import type { PartInfo } from '@/services/api/catalog'
import { amount, supplierNumber, type Money } from '@/services/api/types'

/**
 * The trader's cart (specs 008 and 020). Every cart call returns the whole cart; the two actions
 * turn lines into an order: `purchases` the in-stock lines (paid straight away), `availability-
 * requests` the others (sent to their suppliers).
 */

export interface ApiCartItem {
  id: number
  offer_id: number
  /** «المورد N» saved at the first add (C-30). */
  label: string
  /** `null` once the line is no longer available. */
  part: PartInfo | null
  quantity: number
  available: boolean
  in_stock: boolean
  unit_price: Money | null
  line_total: string | null
}

export type CartBlockerCode = 'empty' | 'unavailable_items'

export interface ApiCart {
  items: ApiCartItem[]
  items_count: number
  totals: Money
  stock: 'all' | 'none' | 'some'
  can_buy_now: boolean
  can_request: boolean
  blockers: Array<{ code: CartBlockerCode; message: string }>
}

export function fetchCart(): Promise<ApiCart> {
  return api<ApiCart>('cart')
}

/** The same offer again adds to its line. `422 offer_unavailable`, `422 quantity_limit`. */
export function addCartItem(offerId: number, quantity: number): Promise<ApiCart> {
  return api<ApiCart>('cart/items', {
    method: 'POST',
    body: { offer_id: offerId, quantity },
  })
}

export function updateCartItem(itemId: number, quantity: number): Promise<ApiCart> {
  return api<ApiCart>(`cart/items/${itemId}`, { method: 'PATCH', body: { quantity } })
}

export function removeCartItem(itemId: number): Promise<ApiCart> {
  return api<ApiCart>(`cart/items/${itemId}`, { method: 'DELETE' })
}

export function emptyCart(): Promise<ApiCart> {
  return api<ApiCart>('cart', { method: 'DELETE' })
}

/**
 * Buys the in-stock lines: one order, payable at once. `422` codes: `empty`, `unavailable_items`,
 * `no_stock_items`, `stock_changed` (+ `item_ids`, cart line ids); nothing happens on any of them.
 */
export function purchaseInStock(): Promise<Order> {
  return api<Order>('cart/purchases', { method: 'POST' })
}

/** Sends the lines that need confirmation. `422`: `empty`, `unavailable_items`, `nothing_to_confirm`. */
export function requestAvailability(): Promise<Order> {
  return api<Order>('cart/availability-requests', { method: 'POST' })
}

/** A cart line as the cart screens show it. */
export function toCartItem(item: ApiCartItem): CartItem {
  return {
    id: String(item.id),
    offerId: item.offer_id,
    title: item.part?.name ?? '',
    partNumber: item.part?.number ?? '',
    supplierPosition: supplierNumber(item.label),
    supplierId: item.label,
    brandName: item.part?.brand ?? '',
    brandLogo: item.part?.brand_logo ?? '',
    type: item.part?.type ?? 'original',
    countryId: '',
    countryName: item.part?.origin ?? null,
    unitPrice: amount(item.unit_price?.total),
    quantity: item.quantity,
    available: item.available,
    inStock: item.in_stock,
  }
}
