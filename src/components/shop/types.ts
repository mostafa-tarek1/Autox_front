import type { LocalizedText } from '@/composables/useLocalizedText'
import type { PartType } from '@/types/catalog'

/**
 * Whether a cart line is bought straight away (the supplier gave a quantity that covers it), goes
 * through the availability request first, or can no longer be ordered at all ("متوفر في المخزن" /
 * "يحتاج لتأكيد التوفر" / "غير متاحة").
 */
export type CartAvailability = 'inStock' | 'needsConfirmation' | 'unavailable'

export interface CartItem {
  /** The cart line id (the API's `items[].id`), as a string. */
  id: string
  /** The offer the line holds (`offer_id`): the search cards find their quantity by it. */
  offerId?: number
  title: LocalizedText
  partNumber: string
  /**
   * The number the part showed in search, «الشركة رقم N» (the API's `label`): kept from the line's
   * first add and never renumbered (C-30). The cart groups its lines by it.
   */
  supplierPosition: number
  /**
   * Opaque key of the real supplier, mock-only: the server splits a direct order per supplier by
   * it. The API never sends it to the trader.
   */
  supplierId: string
  brandName: LocalizedText
  brandLogo: string
  type: PartType
  countryId: string
  /** The country's name as the API sends it. */
  countryName?: LocalizedText | null
  unitPrice: number
  quantity: number
  /**
   * The API's `available`: false once the offer was stopped or deleted (spec 008). The API still
   * names the part but sends no price; the line is out of the totals and blocks both cart actions
   * until the trader removes it.
   */
  available: boolean
  /**
   * The API's `in_stock`: the supplier's quantity covers this line's quantity, so it is bought
   * straight away. Only the yes/no reaches the trader, never the quantity itself (C-263).
   */
  inStock: boolean
}

/**
 * Cart lines grouped under «الشركة رقم {position}» (Figma 588:16341), the number each line showed
 * in search (C-30), lowest first. The trader never learns the supplier, so one supplier found in
 * two searches may sit under two numbers, and two suppliers under one: that is accepted (spec 008).
 */
export interface CartSupplierGroup {
  position: number
  total: number
  items: CartItem[]
}

/** Totals of the order being paid on the payment screens. */
export interface PaymentSummary {
  count: number
  subtotal: number
  vat: number
  total: number
}
