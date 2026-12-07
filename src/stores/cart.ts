import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import type { CartItem, CartSupplierGroup, PaymentSummary } from '@/components/shop/types'
import { placeDirectOrder } from '@/mocks/orders'
import {
  initialCartItems,
  mockLineInStock,
  mockOfferAvailable,
  reserveMockStock,
  VAT_AMOUNT,
} from '@/mocks/shop'
import type { Product } from '@/types/catalog'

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

/** A line can no longer be ordered (422 `unavailable_items`): nothing was done. */
type UnavailableItems = { status: 'unavailableItems'; itemIds: string[] }

/**
 * Outcome of buying the in-stock lines (`POST cart/purchases`, spec 020):
 * - `created`: an order exists, its lines left the cart and its payment deadline is running;
 * - `unavailableItems`: a line is no longer available; nothing was bought until it is removed;
 * - `stockChanged`: an in-stock line is no longer covered (someone bought first, or the supplier
 *   changed the quantity). Nothing was bought; those lines now need confirmation;
 * - `noStockItems`: no line is in stock.
 */
export type PurchaseResult =
  | { status: 'created'; orderId: string }
  | UnavailableItems
  | { status: 'stockChanged'; itemIds: string[] }
  | { status: 'noStockItems' }

/** Outcome of `POST cart/availability-requests`: the lines were sent, or one is unavailable. */
export type AvailabilityRequestResult = { status: 'sent' } | UnavailableItems

/**
 * Cart state for the UI phase, following the API of spec 020. A line's `inStock` is the API's
 * answer for its current quantity (mocked by `mockLineInStock`), asked again whenever the quantity
 * changes. In-stock lines are bought straight away as an order that is then paid; the others are
 * sent to their suppliers as an availability request and paid later from the orders list. Each
 * of the two takes only its own lines out of the cart (C-253). A line whose offer was stopped or
 * deleted is `available: false`: it is out of the totals and blocks both until it is removed
 * (the API's `unavailable_items` blocker, spec 008).
 */
export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>(structuredClone(initialCartItems))

  /** Lines that can still be ordered: only they count in the totals and the stock state. */
  const availableItems = computed(() => items.value.filter((item) => item.available))
  const unavailableItems = computed(() => items.value.filter((item) => !item.available))
  /** The API's `unavailable_items` blocker: neither cart action runs until those lines go. */
  const isBlocked = computed(() => unavailableItems.value.length > 0)

  const summary = computed(() => summarize(availableItems.value))
  const itemsCount = computed(() => summary.value.count)
  const subtotal = computed(() => summary.value.subtotal)
  const vat = computed(() => summary.value.vat)
  const total = computed(() => summary.value.total)

  const inStockItems = computed(() => items.value.filter((item) => item.inStock))

  /**
   * Lines grouped by the number they showed in search («الشركة رقم N», C-30), lowest first. The
   * number stays with the line, so buying or removing other lines never renumbers a group.
   */
  const groups = computed<CartSupplierGroup[]>(() => {
    const byPosition = new Map<number, CartSupplierGroup>()
    for (const item of items.value) {
      const group = byPosition.get(item.supplierPosition) ?? {
        position: item.supplierPosition,
        total: 0,
        items: [],
      }
      group.items.push(item)
      group.total += item.available ? lineTotal(item) : 0
      byPosition.set(item.supplierPosition, group)
    }
    return [...byPosition.values()].sort((first, second) => first.position - second.position)
  })

  /**
   * Drives the cart button (the API's `stock`, over the available lines): everything in stock →
   * "اتمام الشراء"; nothing in stock → "طلب تأكيد التوفر"; a mix → "دفع المنتجات المتوفرة حاليا",
   * the rest stays in the cart.
   */
  const stock = computed<'all' | 'none' | 'some'>(() => {
    const inStock = inStockItems.value.length
    if (inStock === availableItems.value.length) {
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
      setQuantity(existing.id, existing.quantity + quantity)
      return
    }
    items.value.push({
      id: product.id,
      title: product.title,
      partNumber: product.partNumber,
      supplierPosition: product.supplierPosition,
      supplierId: product.supplierId,
      brandName: '',
      brandLogo: product.brandLogo,
      type: product.type,
      countryId: product.countryId,
      unitPrice: product.price,
      quantity,
      available: mockOfferAvailable(product.id),
      inStock: mockLineInStock(product.id, quantity),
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
    item.inStock = mockLineInStock(id, quantity)
  }

  function remove(id: string): void {
    items.value = items.value.filter((item) => item.id !== id)
  }

  /** Mock of `GET cart`: each line's availability and stock as the server sees them now. */
  function refresh(): void {
    for (const item of items.value) {
      item.available = mockOfferAvailable(item.id)
      item.inStock = mockLineInStock(item.id, item.quantity)
    }
  }

  /**
   * The first check of both cart actions: the lines that can no longer be ordered (422
   * `unavailable_items`), marked as such. The stock is left alone, so a covered line that changed
   * still ends in `stock_changed`.
   */
  function findUnavailable(): UnavailableItems | null {
    for (const item of items.value) {
      if (!mockOfferAvailable(item.id)) {
        item.available = false
        item.inStock = false
      }
    }
    const ids = unavailableItems.value.map((item) => item.id)
    return ids.length ? { status: 'unavailableItems', itemIds: ids } : null
  }

  /**
   * Mock of `POST cart/purchases`. The in-stock lines are checked again first; if one is no longer
   * covered nothing happens and the cart shows its new state. Otherwise their quantities are
   * reserved, one order is created with the payment deadline counted from now, and only those
   * lines leave the cart. The trader then pays that order (`checkout-payment?order=`).
   */
  function purchaseInStock(): PurchaseResult {
    const unavailable = findUnavailable()
    if (unavailable) {
      return unavailable
    }
    const lines = items.value.filter((item) => item.inStock)
    if (!lines.length) {
      return { status: 'noStockItems' }
    }
    const changed = lines.filter((line) => !mockLineInStock(line.id, line.quantity))
    if (changed.length) {
      for (const line of changed) {
        line.inStock = false
      }
      return { status: 'stockChanged', itemIds: changed.map((line) => line.id) }
    }
    for (const line of lines) {
      reserveMockStock(line.id, line.quantity)
    }
    const orderId = placeDirectOrder(lines, summarize(lines))
    items.value = items.value.filter((item) => !lines.includes(item))
    return { status: 'created', orderId }
  }

  /**
   * Mock of `POST cart/availability-requests`: only the lines that need confirmation are sent to
   * their suppliers and leave the cart; in-stock lines stay for a direct purchase.
   */
  function requestAvailability(): AvailabilityRequestResult {
    const unavailable = findUnavailable()
    if (unavailable) {
      return unavailable
    }
    items.value = items.value.filter((item) => item.inStock)
    return { status: 'sent' }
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
    unavailableItems,
    isBlocked,
    groups,
    stock,
    lineTotal,
    add,
    setQuantity,
    remove,
    refresh,
    purchaseInStock,
    requestAvailability,
    clear,
  }
})
