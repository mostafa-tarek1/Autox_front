import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { composeAddressDetails, nextAddressDetails } from '@/components/shop/deliveryAddress'
import type { ApiCart, ApiCartItem } from '@/services/api/cart'
import { useCartStore } from '@/stores/cart'
import type { Product } from '@/types/catalog'

const money = (total: number) => ({
  before_vat: (total / 1.15).toFixed(2),
  vat: (total - total / 1.15).toFixed(2),
  total: total.toFixed(2),
})

function line(
  id: number,
  label: string,
  price: number,
  quantity: number,
  inStock = false,
): ApiCartItem {
  return {
    id,
    offer_id: id * 10,
    label,
    part: {
      id,
      number: `P-${id}`,
      name: `قطعة ${id}`,
      type: 'original',
      type_label: 'أصلي',
      brand: 'تويوتا',
      origin: 'اليابان',
    },
    quantity,
    available: true,
    in_stock: inStock,
    unit_price: money(price),
    line_total: (price * quantity).toFixed(2),
  }
}

function cartOf(items: ApiCartItem[]): ApiCart {
  const available = items.filter((item) => item.available)
  const total = available.reduce((sum, item) => sum + Number(item.line_total ?? 0), 0)
  const inStock = available.filter((item) => item.in_stock).length
  const unavailable = items.length - available.length
  return {
    items,
    items_count: items.length,
    totals: money(total),
    stock: inStock === available.length ? 'all' : inStock === 0 ? 'none' : 'some',
    can_buy_now: inStock > 0 && !unavailable,
    can_request: inStock < available.length && !unavailable,
    blockers: unavailable ? [{ code: 'unavailable_items', message: 'بند لم يعد متاحًا.' }] : [],
  }
}

/** A fake cart server: answers the cart routes from `lines`, other routes from `extra`. */
function useCartServer(
  lines: ApiCartItem[],
  extra: (request: RecordedRequest) => FakeReply | undefined = () => undefined,
) {
  let items = structuredClone(lines)
  const server = useFakeApi((request) => {
    const handled = extra(request)
    if (handled) {
      return handled
    }
    const match = request.path.match(/^cart\/items\/(\d+)$/)
    if (request.method === 'PATCH' && match) {
      const target = items.find((item) => item.id === Number(match[1]))
      if (target) {
        target.quantity = (request.body as { quantity: number }).quantity
        target.line_total = (Number(target.unit_price?.total) * target.quantity).toFixed(2)
      }
    }
    if (request.method === 'DELETE' && match) {
      items = items.filter((item) => item.id !== Number(match[1]))
    }
    return { data: cartOf(items) }
  })
  return {
    ...server,
    setItems: (next: ApiCartItem[]) => (items = next),
  }
}

const product: Product = {
  id: '70',
  offerId: 70,
  title: 'part',
  partNumber: 'X-1',
  supplierId: 'offer-70',
  supplierPosition: 1,
  brandLogo: '',
  type: 'original',
  countryId: '',
  price: 10,
}

describe('cart store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('groups lines by the number they showed in search, «الشركة رقم N», with each group total', async () => {
    useCartServer([
      line(1, 'المورد 2', 100, 1),
      line(2, 'المورد 1', 1000, 2, true),
      line(3, 'المورد 1', 80, 2, true),
    ])
    const cart = useCartStore()
    await cart.refresh()

    expect(cart.groups.map((group) => [group.position, group.total])).toEqual([
      [1, 2160],
      [2, 100],
    ])
    expect(cart.itemsCount).toBe(5)
    expect(cart.total).toBe(2260)
    expect(cart.stock).toBe('some')
    expect(cart.inStockItems.map((item) => item.id)).toEqual(['2', '3'])
  })

  it('shows a new quantity at once, then the server answer', async () => {
    const { requests } = useCartServer([line(1, 'المورد 1', 100, 1)])
    const cart = useCartStore()
    await cart.refresh()

    const change = cart.setQuantity('1', 3)
    expect(cart.items[0]?.quantity).toBe(3)
    await change

    expect(requests.at(-1)).toMatchObject({
      method: 'PATCH',
      path: 'cart/items/1',
      body: { quantity: 3 },
    })
    expect(cart.groups[0]?.total).toBe(300)
  })

  it('sends quick changes one after the other, in order', async () => {
    const { requests } = useCartServer([line(1, 'المورد 1', 100, 1)])
    const cart = useCartStore()
    await cart.refresh()

    await Promise.all([
      cart.setQuantity('1', 2),
      cart.setQuantity('1', 3),
      cart.setQuantity('1', 4),
    ])

    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.body)).toEqual([
      { quantity: 2 },
      { quantity: 3 },
      { quantity: 4 },
    ])
    expect(cart.items[0]?.quantity).toBe(4)
  })

  it('drops a line when its quantity reaches zero', async () => {
    const { requests } = useCartServer([line(1, 'المورد 1', 100, 1), line(2, 'المورد 2', 50, 1)])
    const cart = useCartStore()
    await cart.refresh()

    await cart.setQuantity('1', 0)

    expect(requests.at(-1)).toMatchObject({ method: 'DELETE', path: 'cart/items/1' })
    expect(cart.items.map((item) => item.id)).toEqual(['2'])
  })

  it('adds an offer by its id, and a part-level card by its cheapest offer', async () => {
    const { requests } = useCartServer([], (request) =>
      request.path === 'catalog/parts/9'
        ? { data: { part: {}, offers: [{ id: 91 }, { id: 92 }] } }
        : undefined,
    )
    const cart = useCartStore()

    await cart.add(product, 2)
    await cart.add({ ...product, id: 'part-9', offerId: undefined, partId: 9 })

    const adds = requests.filter((r) => r.method === 'POST' && r.path === 'cart/items')
    expect(adds.map((r) => r.body)).toEqual([
      { offer_id: 70, quantity: 2 },
      { offer_id: 91, quantity: 1 },
    ])
  })

  it('remembers the offer a part-level card added, so the card finds that line', async () => {
    useCartServer([], (request) =>
      request.path === 'catalog/parts/9'
        ? { data: { part: {}, offers: [{ id: 91 }, { id: 92 }] } }
        : undefined,
    )
    const cart = useCartStore()
    const partCard: Product = { ...product, id: 'part-9', offerId: undefined, partId: 9 }

    expect(cart.offerOf(product)).toBe(70)
    expect(cart.offerOf(partCard)).toBeUndefined()
    await cart.add(partCard)
    expect(cart.offerOf(partCard)).toBe(91)
  })

  it('keeps the server message when a change is refused, and shows the cart as it is', async () => {
    useCartServer([line(1, 'المورد 1', 100, 1)], (request) =>
      request.method === 'POST' && request.path === 'cart/items'
        ? { status: 422, message: 'العرض لم يعد متاحًا.', data: { code: 'offer_unavailable' } }
        : undefined,
    )
    const cart = useCartStore()

    expect(await cart.add(product)).toBe(false)
    expect(cart.error).toBe('العرض لم يعد متاحًا.')
    expect(cart.items.map((item) => item.id)).toEqual(['1'])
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

describe('cart actions', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('buys the in-stock lines as an order and reads the cart again', async () => {
    const server = useCartServer(
      [line(1, 'المورد 1', 100, 1, true), line(2, 'المورد 2', 50, 1)],
      (request) => {
        if (request.path === 'cart/purchases') {
          server.setItems([line(2, 'المورد 2', 50, 1)])
          return { status: 201, data: { reference: '7KQ2M9XH4P', items: [] } }
        }
        return undefined
      },
    )
    const cart = useCartStore()
    await cart.refresh()

    expect(await cart.purchaseInStock()).toEqual({ status: 'created', orderId: '7KQ2M9XH4P' })
    expect(cart.items.map((item) => item.id)).toEqual(['2'])
    expect(cart.stock).toBe('none')
  })

  it('buys nothing when the stock changed meanwhile, and shows the new state', async () => {
    const server = useCartServer([line(1, 'المورد 1', 100, 3, true)], (request) => {
      if (request.path === 'cart/purchases') {
        server.setItems([line(1, 'المورد 1', 100, 3, false)])
        return {
          status: 422,
          message: 'تغيّرت الكمية.',
          data: { code: 'stock_changed', item_ids: [1] },
        }
      }
      return undefined
    })
    const cart = useCartStore()
    await cart.refresh()

    expect(await cart.purchaseInStock()).toEqual({ status: 'stockChanged', itemIds: ['1'] })
    expect(cart.items[0]?.inStock).toBe(false)
  })

  it('blocks both actions while a stopped offer stays in the cart', async () => {
    const stopped = {
      ...line(2, 'المورد 2', 50, 1),
      available: false,
      part: null,
      unit_price: null,
      line_total: null,
    }
    const refused = {
      status: 422,
      message: 'بند لم يعد متاحًا.',
      data: { code: 'unavailable_items', item_ids: [2] },
    }
    useCartServer([line(1, 'المورد 1', 100, 1, true), stopped], (request) =>
      request.method === 'POST' && request.path.startsWith('cart/') && request.path !== 'cart/items'
        ? refused
        : undefined,
    )
    const cart = useCartStore()
    await cart.refresh()

    expect(cart.isBlocked).toBe(true)
    expect(cart.total).toBe(100)
    expect(await cart.purchaseInStock()).toEqual({ status: 'unavailableItems', itemIds: ['2'] })
    expect(await cart.requestAvailability()).toEqual({ status: 'unavailableItems', itemIds: ['2'] })
  })

  it('sends the lines that need confirmation and keeps the in-stock ones', async () => {
    const server = useCartServer(
      [line(1, 'المورد 1', 100, 1, true), line(2, 'المورد 2', 50, 1)],
      (request) => {
        if (request.path === 'cart/availability-requests') {
          server.setItems([line(1, 'المورد 1', 100, 1, true)])
          return { status: 201, data: { reference: '9KGU7Q8WJU', items: [] } }
        }
        return undefined
      },
    )
    const cart = useCartStore()
    await cart.refresh()

    expect(await cart.requestAvailability()).toEqual({ status: 'sent', orderId: '9KGU7Q8WJU' })
    expect(cart.items.map((item) => item.id)).toEqual(['1'])
    expect(cart.stock).toBe('all')
  })

  it('never gives the trader the supplier quantity, only whether a line is in stock', async () => {
    useCartServer([line(1, 'المورد 1', 100, 1, true)])
    const cart = useCartStore()
    await cart.refresh()

    for (const item of cart.items) {
      expect(Object.keys(item)).not.toContain('stockQuantity')
      expect(typeof item.inStock).toBe('boolean')
    }
  })
})
