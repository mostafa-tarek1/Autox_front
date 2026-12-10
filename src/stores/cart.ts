import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import type { CartItem, CartSupplierGroup } from '@/components/shop/types'
import {
  addCartItem,
  emptyCart,
  fetchCart,
  purchaseInStock as apiPurchaseInStock,
  removeCartItem,
  requestAvailability as apiRequestAvailability,
  toCartItem,
  updateCartItem,
  type ApiCart,
} from '@/services/api/cart'
import { fetchPart } from '@/services/api/catalog'
import { ApiError } from '@/services/api/client'
import { amount } from '@/services/api/types'
import type { Product } from '@/types/catalog'

/** A line can no longer be ordered (422 `unavailable_items`): nothing was done. */
type UnavailableItems = { status: 'unavailableItems'; itemIds: string[] }

/** The call failed for another reason; `message` is the server's, in the UI language. */
type Failed = { status: 'failed'; message: string }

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
  | Failed

/** Outcome of `POST cart/availability-requests`: the lines were sent, or one is unavailable. */
export type AvailabilityRequestResult = { status: 'sent'; orderId: string } | UnavailableItems | Failed

/**
 * The trader's cart from the API (specs 008 and 020). Every cart call returns the whole cart,
 * which replaces the local copy; changes run one after the other so a fast stepper cannot apply
 * an older answer last. A quantity change shows at once and is corrected by the answer.
 *
 * In-stock lines are bought straight away as an order that is then paid; the others are sent to
 * their suppliers as an availability request and paid later from the orders list. Each of the two
 * takes only its own lines out of the cart (C-253). A line whose offer was stopped or deleted is
 * `available: false`: it is out of the totals and blocks both until it is removed.
 */
export const useCartStore = defineStore('cart', () => {
  const cart = ref<ApiCart | null>(null)
  const items = ref<CartItem[]>([])
  /** Message of the last failed change (offer no longer available, quantity limit…). */
  const error = ref('')

  const availableItems = computed(() => items.value.filter((item) => item.available))
  const unavailableItems = computed(() => items.value.filter((item) => !item.available))
  /** The API's `unavailable_items` blocker: neither cart action runs until those lines go. */
  const isBlocked = computed(
    () => cart.value?.blockers.some((blocker) => blocker.code === 'unavailable_items') ?? false,
  )

  const itemsCount = computed(() =>
    availableItems.value.reduce((sum, item) => sum + item.quantity, 0),
  )
  const subtotal = computed(() => amount(cart.value?.totals.before_vat))
  const vat = computed(() => amount(cart.value?.totals.vat))
  const total = computed(() => amount(cart.value?.totals.total))

  const inStockItems = computed(() => items.value.filter((item) => item.available && item.inStock))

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
  const stock = computed<'all' | 'none' | 'some'>(() => cart.value?.stock ?? 'none')

  function lineTotal(item: CartItem): number {
    return item.unitPrice * item.quantity
  }

  function apply(next: ApiCart): void {
    cart.value = next
    items.value = next.items.map(toCartItem)
  }

  let queue: Promise<unknown> = Promise.resolve()

  /** Runs cart changes in order; a failure keeps its message and reloads the cart. */
  function enqueue(change: () => Promise<ApiCart>): Promise<boolean> {
    const run = queue.then(async () => {
      try {
        apply(await change())
        error.value = ''
        return true
      } catch (cause) {
        error.value = messageOf(cause)
        await reload()
        return false
      }
    })
    queue = run
    return run
  }

  async function reload(): Promise<void> {
    try {
      apply(await fetchCart())
    } catch {
      // Signed out or offline: the cart keeps what it showed.
    }
  }

  /** `GET cart`: each line's availability and stock as the server sees them now. */
  function refresh(): Promise<void> {
    const run = queue.then(reload)
    queue = run
    return run
  }

  /** The cart line holding this offer, if any. */
  function lineForOffer(offerId: number | undefined): CartItem | undefined {
    return offerId === undefined ? undefined : items.value.find((item) => item.offerId === offerId)
  }

  /** The offer each part-level card added, by part id: its part's cheapest offer at the time. */
  const partOffers = ref<Record<number, number>>({})

  /**
   * The offer a card adds: its own, or for a part-level card (an alternative, a suggestion) the
   * one it added last; `undefined` until such a card adds one.
   */
  function offerOf(product: Product): number | undefined {
    if (product.offerId !== undefined) {
      return product.offerId
    }
    return product.partId === undefined ? undefined : partOffers.value[product.partId]
  }

  /**
   * Adds an offer (`POST cart/items`; the same offer again adds to its line). A part-level card
   * (an alternative) adds its cheapest offer, «المورد 1» on the part's page, and remembers it so
   * the card shows that line rather than another supplier's line of the same part.
   */
  function add(product: Product, quantity = 1): Promise<boolean> {
    return enqueue(async () => {
      const offerId = product.offerId ?? (await cheapestOffer(product.partId))
      const next = await addCartItem(offerId, quantity)
      if (product.offerId === undefined && product.partId !== undefined) {
        partOffers.value = { ...partOffers.value, [product.partId]: offerId }
      }
      return next
    })
  }

  function setQuantity(id: string, quantity: number): Promise<boolean> {
    if (quantity <= 0) {
      return remove(id)
    }
    const item = items.value.find((entry) => entry.id === id)
    if (item) {
      item.quantity = quantity
    }
    return enqueue(() => updateCartItem(Number(id), quantity))
  }

  function remove(id: string): Promise<boolean> {
    items.value = items.value.filter((item) => item.id !== id)
    return enqueue(() => removeCartItem(Number(id)))
  }

  function clear(): Promise<boolean> {
    return enqueue(emptyCart)
  }

  /**
   * `POST cart/purchases`: the in-stock lines become one order, paid next
   * (`checkout-payment?order=<reference>`). On `stock_changed` nothing is bought and the cart is
   * read again, so it shows which lines now need confirmation.
   */
  async function purchaseInStock(): Promise<PurchaseResult> {
    await queue
    try {
      const order = await apiPurchaseInStock()
      await refresh()
      return { status: 'created', orderId: order.reference }
    } catch (cause) {
      await refresh()
      if (cause instanceof ApiError) {
        const itemIds = (cause.field<number[]>('item_ids') ?? []).map(String)
        switch (cause.code) {
          case 'unavailable_items':
            return { status: 'unavailableItems', itemIds }
          case 'stock_changed':
            return { status: 'stockChanged', itemIds }
          case 'no_stock_items':
          case 'empty':
            return { status: 'noStockItems' }
        }
      }
      return { status: 'failed', message: messageOf(cause) }
    }
  }

  /**
   * `POST cart/availability-requests`: only the lines that need confirmation are sent to their
   * suppliers and leave the cart; in-stock lines stay for a direct purchase.
   */
  async function requestAvailability(): Promise<AvailabilityRequestResult> {
    await queue
    try {
      const order = await apiRequestAvailability()
      await refresh()
      return { status: 'sent', orderId: order.reference }
    } catch (cause) {
      await refresh()
      if (cause instanceof ApiError && cause.code === 'unavailable_items') {
        return {
          status: 'unavailableItems',
          itemIds: (cause.field<number[]>('item_ids') ?? []).map(String),
        }
      }
      return { status: 'failed', message: messageOf(cause) }
    }
  }

  return {
    items,
    error,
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
    lineForOffer,
    offerOf,
    add,
    setQuantity,
    remove,
    refresh,
    purchaseInStock,
    requestAvailability,
    clear,
  }
})

async function cheapestOffer(partId: number | undefined): Promise<number> {
  if (partId === undefined) {
    throw new ApiError(422, '')
  }
  const detail = await fetchPart(partId)
  const offer = detail.offers[0]
  if (!offer) {
    throw new ApiError(404, '')
  }
  return offer.id
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : ''
}
