import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { composeAddressDetails, nextAddressDetails } from '@/components/shop/deliveryAddress'
import { currentOrders, findDirectOrder } from '@/mocks/orders'
import { resetMockSupplierStock, setMockOfferAvailable, setMockSupplierStock } from '@/mocks/shop'
import { useCartStore } from '@/stores/cart'
import type { Product } from '@/types/catalog'

const product: Product = {
  id: 'x',
  title: 'part',
  partNumber: 'X-1',
  supplierId: 'supplier-x',
  supplierPosition: 1,
  brandLogo: '',
  type: 'original',
  countryId: 'japan',
  price: 10,
}

describe('cart store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('groups lines per supplier as «الشركة رقم 1», «الشركة رقم 2» with each group total', () => {
    const cart = useCartStore()

    expect(cart.groups.map((group) => [group.position, Math.round(group.total)])).toEqual([
      [1, 2160],
      [2, 200],
    ])
    expect(cart.itemsCount).toBe(7)
  })

  it('keeps the number a part showed in search, even when added again from another search', () => {
    const cart = useCartStore()
    cart.add({ ...product, id: 'part-5', supplierPosition: 5 })
    cart.add({ ...product, id: 'part-5', supplierPosition: 3 })

    expect(cart.groups.map((group) => group.position)).toEqual([1, 2, 5])
  })

  it('drops a line when its quantity reaches zero', () => {
    const cart = useCartStore()
    cart.setQuantity('cart-2', 0)

    expect(cart.items.map((item) => item.id)).toEqual(['cart-1', 'cart-3'])
  })
})

describe('composeAddressDetails', () => {
  it('joins the filled address parts and skips the empty ones', () => {
    expect(composeAddressDetails(['الرياض', ' حي العليا ', '', null, '123'])).toBe(
      'الرياض, حي العليا, 123',
    )
  })
})

describe('nextAddressDetails', () => {
  const saved = 'الرياض, حي النرجس, شارع الملك فهد, 12'

  it('keeps a saved address when only the city changes', () => {
    expect(nextAddressDetails(saved, 'جدة', ['', '', ''], false)).toBe(saved)
  })

  it('composes the text again once district, street or building is filled', () => {
    expect(nextAddressDetails(saved, 'جدة', ['حي الروضة', '', ''], false)).toBe('جدة, حي الروضة')
  })

  it('never overwrites a text the trader typed by hand', () => {
    expect(nextAddressDetails('نص كتبه التاجر', 'جدة', ['حي الروضة', '', ''], true)).toBe(
      'نص كتبه التاجر',
    )
  })
})

describe('cart stock', () => {
  beforeEach(() => {
    resetMockSupplierStock()
    setActivePinia(createPinia())
  })

  it('is in stock only while the supplier quantity covers the one asked for', () => {
    const cart = useCartStore()
    const line = () => cart.items.find((item) => item.id === 'cart-3')

    expect(line()?.inStock).toBe(false)
    cart.setQuantity('cart-3', 2)
    expect(line()?.inStock).toBe(true)
  })

  it('never gives the trader the supplier quantity, only whether it is in stock', () => {
    const cart = useCartStore()

    for (const item of cart.items) {
      expect(Object.keys(item)).not.toContain('stockQuantity')
      expect(typeof item.inStock).toBe('boolean')
    }
  })

  it('buys the in-stock lines of a mixed cart as an order and keeps the rest', () => {
    const cart = useCartStore()
    expect(cart.stock).toBe('some')

    const result = cart.purchaseInStock()

    expect(result.status).toBe('created')
    const orderId = result.status === 'created' ? result.orderId : ''
    expect(Math.round(findDirectOrder(orderId)!.summary.subtotal)).toBe(2160)
    expect(currentOrders[0]).toMatchObject({ id: orderId })
    expect(currentOrders[0]!.sellers.every((part) => part.status === 'awaitingPayment')).toBe(true)
    expect(cart.items.map((item) => item.id)).toEqual(['cart-3'])
    expect(cart.groups.map((group) => group.position)).toEqual([2])
    expect(currentOrders[0]!.sellers.map((part) => part.seller)).toEqual([
      expect.objectContaining({ ar: 'الشركة رقم 1' }),
    ])
    expect(cart.stock).toBe('none')
  })

  it('reserves what was bought, so the same offer covers less afterwards', () => {
    const cart = useCartStore()
    cart.purchaseInStock()

    cart.add({ ...product, id: 'cart-1' }, 8)
    expect(cart.items.find((item) => item.id === 'cart-1')?.inStock).toBe(false)
  })

  it('buys nothing when the stock changed meanwhile and flags the changed lines', () => {
    const cart = useCartStore()
    const ordersBefore = currentOrders.length
    setMockSupplierStock('cart-1', 1)

    expect(cart.purchaseInStock()).toEqual({ status: 'stockChanged', itemIds: ['cart-1'] })
    expect(currentOrders).toHaveLength(ordersBefore)
    expect(cart.items.map((item) => [item.id, item.inStock])).toEqual([
      ['cart-1', false],
      ['cart-2', true],
      ['cart-3', false],
    ])
  })

  it('sends only the lines that need confirmation to the availability request', () => {
    const cart = useCartStore()
    cart.requestAvailability()

    expect(cart.items.map((item) => item.id)).toEqual(['cart-1', 'cart-2'])
    expect(cart.stock).toBe('all')
  })

  it('needs confirmation once the quantity goes above the supplier stock', () => {
    const cart = useCartStore()
    cart.setQuantity('cart-1', 11)

    expect(cart.inStockItems.map((item) => item.id)).toEqual(['cart-2'])
  })

  it('blocks both actions while a stopped offer stays in the cart, until it is removed', () => {
    const cart = useCartStore()
    const ordersBefore = currentOrders.length
    setMockOfferAvailable('cart-2', false)
    cart.refresh()

    expect(cart.isBlocked).toBe(true)
    expect(Math.round(cart.subtotal)).toBe(2200)
    expect(cart.purchaseInStock()).toEqual({ status: 'unavailableItems', itemIds: ['cart-2'] })
    expect(cart.requestAvailability()).toEqual({ status: 'unavailableItems', itemIds: ['cart-2'] })
    expect(currentOrders).toHaveLength(ordersBefore)
    expect(cart.items).toHaveLength(3)

    cart.remove('cart-2')
    expect(cart.isBlocked).toBe(false)
    expect(cart.purchaseInStock().status).toBe('created')
  })

  it('finds a line stopped after the cart was opened when buying, and buys nothing', () => {
    const cart = useCartStore()
    setMockOfferAvailable('cart-3', false)

    expect(cart.purchaseInStock()).toEqual({ status: 'unavailableItems', itemIds: ['cart-3'] })
    expect(cart.items.find((item) => item.id === 'cart-3')?.available).toBe(false)
  })

  it('sends a part without a supplier quantity to the availability request', () => {
    const cart = useCartStore()
    cart.clear()
    cart.add(product)
    expect(cart.stock).toBe('none')

    cart.clear()
    cart.add({ ...product, id: 'part-1' }, 2)
    expect(cart.stock).toBe('all')
    cart.add({ ...product, id: 'part-1' }, 4)
    expect(cart.stock).toBe('none')
  })
})
