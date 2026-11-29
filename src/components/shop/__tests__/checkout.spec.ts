import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { composeAddressDetails, validateDeliveryAddress } from '@/components/shop/deliveryAddress'
import type { DeliveryAddress } from '@/components/shop/types'
import { localizedKey } from '@/composables/useLocalizedText'
import { useCartStore } from '@/stores/cart'

const address: DeliveryAddress = {
  fullName: 'فهد العتيبي',
  phone: '512345678',
  city: 'riyadh',
  district: '',
  street: '',
  building: '',
  details: '',
}

describe('validateDeliveryAddress', () => {
  it('accepts a name, a Saudi mobile and a city', () => {
    expect(validateDeliveryAddress(address)).toEqual({})
  })

  it('flags missing name and city and a malformed mobile', () => {
    expect(
      validateDeliveryAddress({ ...address, fullName: ' ', phone: '0512', city: null }),
    ).toEqual({
      fullName: 'required',
      phone: 'invalidPhone',
      city: 'required',
    })
  })
})

describe('cart store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('groups lines per supplier with each group total', () => {
    const cart = useCartStore()

    expect(
      cart.groups.map((group) => [localizedKey(group.supplier), Math.round(group.total)]),
    ).toEqual([
      ['الشركة رقم 9', 2160],
      ['الشركة رقم 4', 200],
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

  it('marks each supplier group with its stock and the cart as a mix', () => {
    const cart = useCartStore()

    expect(cart.groups.map((group) => group.availability)).toEqual(['inStock', 'needsConfirmation'])
    expect(cart.stock).toBe('some')
  })

  it('reports all in stock or none in stock once the other lines are gone', () => {
    const cart = useCartStore()
    const unconfirmed = cart.items.filter((item) => item.availability === 'needsConfirmation')
    unconfirmed.forEach((item) => cart.remove(item.id))
    expect(cart.stock).toBe('all')

    cart.clear()
    cart.add({
      id: 'x',
      title: 'part',
      partNumber: 'X-1',
      supplier: 'supplier',
      brandLogo: '',
      origin: 'original',
      price: 10,
    })
    expect(cart.stock).toBe('none')
  })
})
