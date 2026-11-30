import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import type {
  CartAvailability,
  CartItem,
  CartSupplierGroup,
  PaymentSummary,
} from '@/components/shop/types'
import { initialCartItems, VAT_AMOUNT } from '@/mocks/shop'
import type { Product } from '@/types/catalog'

/**
 * A line is bought straight away only when the supplier gave a quantity that covers the one asked
 * for; a line without a quantity, or asking for more, goes through the availability request.
 */
export function cartAvailability(
  item: Pick<CartItem, 'quantity' | 'stockQuantity'>,
): CartAvailability {
  return item.stockQuantity !== null && item.stockQuantity >= item.quantity
    ? 'inStock'
    : 'needsConfirmation'
}

function summarize(lines: CartItem[]): PaymentSummary {
  const subtotal = lines.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const vat = lines.length ? VAT_AMOUNT : 0
  return {
    count: lines.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    vat,
    total: subtotal + vat,
  }
}

/**
 * Cart state for the UI phase. In-stock lines are paid straight away; the rest are sent to their
 * suppliers as an availability request and paid later from the orders list. Totals are local
 * until the API exists.
 */
export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>(structuredClone(initialCartItems))

  const summary = computed(() => summarize(items.value))
  const itemsCount = computed(() => summary.value.count)
  const subtotal = computed(() => summary.value.subtotal)
  const vat = computed(() => summary.value.vat)
  const total = computed(() => summary.value.total)

  const inStockItems = computed(() =>
    items.value.filter((item) => cartAvailability(item) === 'inStock'),
  )
  /** What the trader pays straight from the cart: the in-stock lines only. */
  const directPurchase = computed(() => summarize(inStockItems.value))

  /** Lines grouped per supplier, numbered in the order suppliers first appear in the cart. */
  const groups = computed<CartSupplierGroup[]>(() => {
    const bySupplier = new Map<string, CartSupplierGroup>()
    for (const item of items.value) {
      const group = bySupplier.get(item.supplierId) ?? {
        supplierId: item.supplierId,
        position: bySupplier.size + 1,
        total: 0,
        items: [],
      }
      group.items.push(item)
      group.total += lineTotal(item)
      bySupplier.set(item.supplierId, group)
    }
    return [...bySupplier.values()]
  })

  /**
   * Drives the cart button: everything in stock → "اتمام الشراء" (pay now); nothing in stock →
   * "طلب تأكيد التوفر"; a mix → pay for what is in stock, the rest stays in the cart.
   */
  const stock = computed<'all' | 'none' | 'some'>(() => {
    const inStock = inStockItems.value.length
    if (inStock === items.value.length) {
      return 'all'
    }
    return inStock === 0 ? 'none' : 'some'
  })

  function lineTotal(item: CartItem): number {
    return item.unitPrice * item.quantity
  }

  function add(product: Product, quantity = 1): void {
    const existing = items.value.find((item) => item.id === product.id)
    if (existing) {
      existing.quantity += quantity
      return
    }
    items.value.push({
      id: product.id,
      title: product.title,
      partNumber: product.partNumber,
      supplierId: product.supplierId,
      brandName: '',
      brandLogo: product.brandLogo,
      type: product.type,
      countryId: product.countryId,
      unitPrice: product.price,
      quantity,
      stockQuantity: product.stockQuantity ?? null,
    })
  }

  function setQuantity(id: string, quantity: number): void {
    const item = items.value.find((entry) => entry.id === id)
    if (!item) {
      return
    }
    if (quantity <= 0) {
      remove(id)
      return
    }
    item.quantity = quantity
  }

  function remove(id: string): void {
    items.value = items.value.filter((item) => item.id !== id)
  }

  /** After a direct purchase the paid lines leave; the rest wait for their availability request. */
  function removeInStock(): void {
    items.value = items.value.filter((item) => cartAvailability(item) !== 'inStock')
  }

  function clear(): void {
    items.value = []
  }

  return {
    items,
    itemsCount,
    subtotal,
    vat,
    total,
    inStockItems,
    directPurchase,
    groups,
    stock,
    lineTotal,
    add,
    setQuantity,
    remove,
    removeInStock,
    clear,
  }
})
