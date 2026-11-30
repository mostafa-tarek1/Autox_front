import type { LocalizedText } from '@/composables/useLocalizedText'
import type { PartType } from '@/types/catalog'

/**
 * Whether a cart line is bought straight away (the supplier gave a quantity that covers it) or
 * goes through the availability request first ("متوفر في المخزن" / "يحتاج لتأكيد التوفر").
 */
export type CartAvailability = 'inStock' | 'needsConfirmation'

export interface CartItem {
  id: string
  title: LocalizedText
  partNumber: string
  /** Opaque key of the supplier: groups the lines, never shown to the trader. */
  supplierId: string
  brandName: LocalizedText
  brandLogo: string
  type: PartType
  countryId: string
  unitPrice: number
  quantity: number
  /** Quantity the supplier says it holds; `null` when it gave none. */
  stockQuantity: number | null
}

/**
 * Cart lines grouped per supplier (Figma 588:16341). The trader never sees who the supplier is:
 * the group is labelled «المورد {position}», in the order suppliers first appear in the cart.
 */
export interface CartSupplierGroup {
  supplierId: string
  position: number
  total: number
  items: CartItem[]
}

export type PaymentMethod = 'wallet' | 'card' | 'mada' | 'tabby' | 'tamara' | 'bankTransfer'

export interface BankAccount {
  bankName: LocalizedText
  bankLogo: string
  beneficiary: LocalizedText
  iban: string
}

/** Totals of the order being paid on the payment screens. */
export interface PaymentSummary {
  count: number
  subtotal: number
  vat: number
  total: number
}
