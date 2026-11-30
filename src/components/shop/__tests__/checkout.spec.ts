import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { composeAddressDetails } from '@/components/shop/deliveryAddress'
import { cartAvailability, useCartStore } from '@/stores/cart'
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

  it('groups lines per supplier as «المورد 1», «المورد 2» with each group total', () => {
    const cart = useCartStore()

    expect(cart.groups.map((group) => [group.position, Math.round(group.total)])).toEqual([
      [1, 2160],
      [2, 200],
    ])
    expect(cart.itemsCount).toBe(7)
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

describe('cart stock', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('is in stock only when the supplier quantity covers the one asked for', () => {
    expect(cartAvailability({ quantity: 2, stockQuantity: 2 })).toBe('inStock')
    expect(cartAvailability({ quantity: 3, stockQuantity: 2 })).toBe('needsConfirmation')
    expect(cartAvailability({ quantity: 1, stockQuantity: null })).toBe('needsConfirmation')
  })

  it('pays the in-stock lines of a mixed cart and keeps the rest for an availability request', () => {
    const cart = useCartStore()

    expect(cart.stock).toBe('some')
    expect(cart.inStockItems.map((item) => item.id)).toEqual(['cart-1', 'cart-2'])
    expect(Math.round(cart.directPurchase.subtotal)).toBe(2160)

    cart.removeInStock()
    expect(cart.items.map((item) => item.id)).toEqual(['cart-3'])
    expect(cart.stock).toBe('none')
  })

  it('needs confirmation once the quantity goes above the supplier stock', () => {
    const cart = useCartStore()
    cart.setQuantity('cart-1', 11)

    expect(cart.inStockItems.map((item) => item.id)).toEqual(['cart-2'])
  })

  it('sends a part without a supplier quantity to the availability request', () => {
    const cart = useCartStore()
    cart.clear()
    cart.add(product)
    expect(cart.stock).toBe('none')

    cart.clear()
    cart.add({ ...product, stockQuantity: 5 }, 2)
    expect(cart.stock).toBe('all')
  })
})
