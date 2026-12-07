import { api } from '@/services/api/client'
import type { Money } from '@/services/api/types'

/** Orders and their checkout (specs 008, 009, 020). A `reference` is 10 characters. */

export type OrderItemStatus =
  | 'awaiting'
  | 'available'
  | 'unavailable'
  | 'lapsed'
  | 'paying'
  | 'paid'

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
