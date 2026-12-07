/**
 * Mock data for the checkout UI phase. Replaced by API calls once the backend endpoints exist.
 */
import hyundai from '@/assets/images/car-brands/hyundai.webp'
import bankAlrajhi from '@/assets/images/shop/bank-alrajhi.webp'
import type { BankAccount, CartItem, PaymentSummary } from '@/components/shop/types'
import { bankNames, brandNames, cityNames, companyNamePlaceholder, partNames } from '@/mocks/names'

/**
 * What the backend holds behind each offer: the quantity its supplier entered. It stays in this
 * file, as it stays on the server: the trader only ever gets the yes/no of `mockLineInStock`
 * (C-263). Offers missing here have no quantity and always go through the availability request.
 */
const initialSupplierStock: Readonly<Record<string, number>> = {
  'cart-1': 10,
  'cart-2': 4,
  'cart-3': 2,
  'part-1': 5,
  'part-2': 10,
  'part-3': 2,
}
let supplierStock: Record<string, number> = { ...initialSupplierStock }

/** Offers that can no longer be ordered (the supplier stopped or deleted them, spec 008). */
let unavailableOffers = new Set<string>()

/**
 * Stands in for the API's `available` on a cart line: false once the offer is stopped or deleted,
 * the supplier no longer sells or the part is hidden. Such a line blocks both cart actions.
 */
export function mockOfferAvailable(offerId: string): boolean {
  return !unavailableOffers.has(offerId)
}

/** Stops an offer behind the trader's back (`false`), or brings it back (`true`). */
export function setMockOfferAvailable(offerId: string, available: boolean): void {
  if (available) {
    unavailableOffers.delete(offerId)
  } else {
    unavailableOffers.add(offerId)
  }
}

/**
 * Stands in for the API's `in_stock` on a cart line: the offer is available and the supplier's
 * quantity covers the quantity asked for. The API answers it again every time the line's quantity
 * changes.
 */
export function mockLineInStock(offerId: string, quantity: number): boolean {
  const held = supplierStock[offerId]
  return mockOfferAvailable(offerId) && held !== undefined && held >= quantity
}

/** A direct purchase takes its quantity off the offer until it is paid or lapses (spec 020). */
export function reserveMockStock(offerId: string, quantity: number): void {
  const held = supplierStock[offerId]
  if (held !== undefined) {
    supplierStock[offerId] = held - quantity
  }
}

/**
 * Changes an offer's stock behind the trader's back (another trader bought it, or the supplier
 * edited it), so `stock_changed` can be shown; `undefined` clears the quantity.
 */
export function setMockSupplierStock(offerId: string, quantity: number | undefined): void {
  if (quantity === undefined) {
    delete supplierStock[offerId]
  } else {
    supplierStock[offerId] = quantity
  }
}

/** Back to the stock and offers the mocks start with (tests). */
export function resetMockSupplierStock(): void {
  supplierStock = { ...initialSupplierStock }
  unavailableOffers = new Set()
}

function cartItem(
  id: string,
  overrides: Partial<Omit<CartItem, 'available' | 'inStock'>>,
): CartItem {
  const item = {
    id,
    title: partNames.isuzuFender,
    partNumber: '04465-0K240',
    supplierPosition: 1,
    supplierId: 'supplier-9',
    brandName: brandNames.hyundai,
    brandLogo: hyundai,
    type: 'original' as const,
    countryId: 'japan',
    unitPrice: 200,
    quantity: 1,
    ...overrides,
  }
  return { ...item, available: mockOfferAvailable(id), inStock: mockLineInStock(id, item.quantity) }
}

/**
 * Cart from Figma 192:3055: two suppliers, line totals 2,000 / 160 (in stock → 2,160) and 200
 * (more asked than the supplier holds → needs confirmation), 7 pieces in all. Unit prices are
 * derived so the line totals match.
 */
export const initialCartItems: CartItem[] = [
  cartItem('cart-1', { quantity: 3, unitPrice: 2000 / 3 }),
  cartItem('cart-2', {
    quantity: 1,
    unitPrice: 160,
    title: partNames.rearRightLamp,
    type: 'aftermarket',
    countryId: 'taiwan',
  }),
  cartItem('cart-3', {
    quantity: 3,
    unitPrice: 200 / 3,
    supplierPosition: 2,
    supplierId: 'supplier-4',
    title: partNames.toyotaFrontRightLamp,
  }),
]

export const VAT_AMOUNT = 100

export const deliveryCities = [
  { value: 'riyadh', label: cityNames.riyadh },
  { value: 'jeddah', label: cityNames.jeddah },
  { value: 'dammam', label: cityNames.dammam },
  { value: 'makkah', label: cityNames.makkah },
  { value: 'madinah', label: cityNames.madinah },
]

/** Order being paid from the orders list ("ادفع الآن"), values from Figma 622:9608. */
export const paymentSummary: PaymentSummary = { count: 9, subtotal: 8900, vat: 100, total: 9000 }

/** Order number shown above the bank transfer details (Figma 675:17401). */
export const paymentOrderNumber = '#AX-10248'

/** A short transfer ("اعادة الدفع"): the rest is paid by another transfer with a new receipt. */
export const shortPayment = { paid: 8000, remaining: 1000 }

/** Wallet balance shown in the "الدفع بالمحفظة" dialog (Figma 753:14027). */
export const walletBalance = 200_000

export const bankAccount: BankAccount = {
  bankName: bankNames.alrajhi,
  bankLogo: bankAlrajhi,
  beneficiary: companyNamePlaceholder,
  iban: 'SA00 0000 0000 0000 0000 0000',
}
