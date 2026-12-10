import type { LocalizedText } from '@/composables/useLocalizedText'
import type { PartType } from '@/types/catalog'

/** The states a seller's part of an order shows as its status chip. */
export type OrderStatus =
  | 'awaitingAvailability'
  | 'quantityUnavailable'
  | 'awaitingPayment'
  | 'awaitingPaymentConfirmation'
  /** The bank-transfer receipt was rejected; the buyer pays again. */
  | 'paymentRejected'
  /** The transfer was less than the order total; the buyer pays again. */
  | 'paymentIncomplete'
  | 'paid'
  /** A state the design does not draw (items that lapsed): the API's label, in a grey pill. */
  | 'other'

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

/** One seller's part of an order: its own status, total and actions (Figma 235:10299). */
export interface SellerOrder {
  id: string
  seller: LocalizedText
  /** The N of the API's «المورد N»: shown as the design's «الشركة رقم N». */
  position?: number
  status: OrderStatus
  /** The API's wording of an `other` status. */
  statusLabel?: string
  total: number
  /** `awaitingPayment`: time the confirmed stock is held until ("موعد الدفع ينتهي في"). */
  paymentDeadline?: string
  /** A rejected or short transfer: the payment «اعادة الدفع» sends another receipt on. */
  retryPayment?: string
  /** The items «حذف الطلب» cancels (not paid, not in a payment); empty: no delete button. */
  cancellable?: number[]
  items: OrderItem[]
}

/** An order in the orders list: placed once from the cart, split per seller. */
export interface OrderRequest {
  id: string
  number: string
  date: string
  sellers: SellerOrder[]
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
  /** The return form's wording of the reason (an i18n key); `reason`, the API's, when it has none. */
  reasonKey?: string
  reason: string
  notes: string
  rejectionReason?: string
  /** API photos are served to their owner only: `url` is fetched with the token. */
  photos: Array<{ url: string; name: string; mime: string }>
}
