import type { LocalizedText } from '@/composables/useLocalizedText'
import type { PartType } from '@/types/catalog'

/** Order-level and shipment-level states shown as status chips. */
export type OrderStatus =
  | 'awaitingAvailability'
  | 'quantityUnavailable'
  | 'awaitingPayment'
  | 'awaitingPaymentConfirmation'
  /** The bank-transfer receipt was rejected; the buyer pays again. */
  | 'paymentRejected'
  /** The transfer was less than the order total; the buyer pays again. */
  | 'paymentIncomplete'
  | 'preparing'
  | 'shipping'
  | 'delivered'
  | 'completed'
  | 'paid'

export type ReturnStatus = 'underReview' | 'rejected' | 'refunded'

/** `previous` is the "طلبات منتهية" (finished orders) tab. */
export type OrdersTab = 'current' | 'previous' | 'returns'

export interface OrderItem {
  id: string
  title: LocalizedText
  partNumber: string
  /** Type, origin and brand: from the API since spec 023 (`countryName`), or mock orders (`countryId`). */
  type?: PartType
  countryId?: string
  countryName?: LocalizedText
  brandName?: LocalizedText
  brandLogo?: string
  quantity: number
  /** Unit price in SAR. */
  price: number
  /** Why the item left the order («غير متوفرة», «سقط التأكيد»), or a paid item's stage. */
  statusLabel?: string
}

export interface Shipment {
  id: string
  number: number
  /** «المورد N»: the API ships per supplier, without a tracking number. */
  label?: string
  status: OrderStatus
  /** The API's own wording for `status`. */
  statusLabel?: string
  trackingNumber?: string
  /** A return or a «لم تصل» report can be opened for one of its items. */
  canRequestReturn?: boolean
  items: OrderItem[]
}

/**
 * `request` orders are per-seller requests that still wait for stock/payment (compact rows);
 * `placed` orders are paid and split into shipments.
 */
export interface Order {
  id: string
  number: string
  kind: 'request' | 'placed'
  status: OrderStatus
  /** The API's own wording for `status`. */
  statusLabel?: string
  seller?: LocalizedText
  date: string
  total: number
  /** Placed orders: tracking number of the grouped `items` block. */
  trackingNumber?: string
  items: OrderItem[]
  /** Placed orders: lines shown as their own cards, outside the tracked block. */
  untrackedItems?: OrderItem[]
  shipments: Shipment[]
}

/** One seller's part of an order: its own status, total and actions (Figma 235:10299). */
export interface SellerOrder {
  id: string
  seller: LocalizedText
  /** The N of the API's «المورد N»: shown as the design's «الشركة رقم N». */
  position?: number
  status: OrderStatus
  total: number
  /** `awaitingPayment`: time the confirmed stock is held until ("موعد الدفع ينتهي في"). */
  paymentDeadline?: string
  /** A rejected or short transfer: the payment «اعادة الدفع» sends another receipt on. */
  retryPayment?: string
  items: OrderItem[]
}

/** An order in the orders list: placed once from the cart, split per seller. */
export interface OrderRequest {
  id: string
  number: string
  date: string
  sellers: SellerOrder[]
}

export interface OrderDetails extends Order {
  recipient: string
  address: string
  cardLast4: string
  subtotal: number
  vat: number
  grandTotal: number
}

export interface ReturnRequest {
  id: string
  orderId: string
  orderNumber: string
  date: string
  status: ReturnStatus
  /** The API's own wording for `status`. */
  statusLabel?: string
  /** The returned part: name and number. */
  part?: string
  reason: string
  notes: string
  rejectionReason?: string
  /** API photos are served to their owner only: `url` is fetched with the token. */
  photos: Array<{ url: string; name: string; mime: string }>
}
