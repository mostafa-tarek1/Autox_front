import type { LocalizedText } from '@/composables/useLocalizedText'
import type { PartOrigin } from '@/types/catalog'

/**
 * Whether the supplier holds the part in stock with a known quantity (bought straight away) or has
 * to confirm availability first (Figma cart 192:3055, "متوفر في المخزن" / "يحتاج لتأكيد التوفر").
 */
export type CartAvailability = 'inStock' | 'needsConfirmation'

export interface CartItem {
  id: string
  title: LocalizedText
  partNumber: string
  supplier: LocalizedText
  brandName: LocalizedText
  brandLogo: string
  origin: PartOrigin
  unitPrice: number
  quantity: number
  availability: CartAvailability
}

/** Cart lines grouped per supplier, as the cart screen shows them (Figma 588:16341). */
export interface CartSupplierGroup {
  supplier: LocalizedText
  /** A supplier's stock is all or nothing, so the group shares its lines' availability. */
  availability: CartAvailability
  total: number
  items: CartItem[]
}

export type PaymentMethod = 'wallet' | 'card' | 'mada' | 'tabby' | 'tamara' | 'bankTransfer'

/** "عنوان التوصيل" block of the cart (Figma 588:16534). */
export interface DeliveryAddress {
  fullName: string
  phone: string
  city: string | null
  district: string
  street: string
  building: string
  details: string
}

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
