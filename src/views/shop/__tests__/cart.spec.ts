import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { TraderAccount } from '@/services/api/auth'
import type { ApiCart, ApiCartItem } from '@/services/api/cart'
import CartView from '@/views/shop/CartView.vue'

vi.mock('@/stores/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/auth')>()),
  readStoredToken: () => 'test-token',
}))

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

function line(id: number, inStock: boolean): ApiCartItem {
  return {
    id,
    offer_id: id * 10,
    label: `المورد ${id}`,
    part: {
      id,
      number: `P-${id}`,
      name: `قطعة ${id}`,
      type: 'original',
      type_label: 'أصلي',
      brand: 'تويوتا',
      origin: 'اليابان',
    },
    quantity: 1,
    available: true,
    in_stock: inStock,
    unit_price: { before_vat: '86.96', vat: '13.04', total: '100.00' },
    line_total: '100.00',
  }
}

function cartOf(items: ApiCartItem[]): ApiCart {
  const inStock = items.filter((item) => item.in_stock).length
  const total = (items.length * 100).toFixed(2)
  return {
    items,
    items_count: items.length,
    totals: { before_vat: total, vat: '0.00', total },
    stock: inStock === items.length ? 'all' : inStock === 0 ? 'none' : 'some',
    can_buy_now: inStock > 0,
    can_request: inStock < items.length,
    blockers: [],
  }
}

/** `GET traders/me` with or without a delivery address. */
function accountOf(hasAddress: boolean): TraderAccount {
  return {
    id: 7,
    name: 'فهد العتيبي',
    phone: '+966500000000',
    email: 'fahad@example.test',
    status: 'approved',
    status_label: 'مقبول',
    status_reason: null,
    can_use_platform: true,
    can_resubmit: false,
    organization: { name: 'مؤسسة النور', commercial_register: '1010123456', vat_number: '3' },
    default_address: hasAddress
      ? ({ id: 3, address: 'حي النخيل', delivery_city: { id: 1, name: 'الرياض' } } as never)
      : null,
    address_complete: hasAddress,
  } as TraderAccount
}

/** A cart server with `items`, the trader's account, and both cart actions answered. */
function useCartServer(items: ApiCartItem[], hasAddress: boolean) {
  return useFakeApi((request: RecordedRequest) => {
    if (request.path === 'traders/me') {
      return { data: accountOf(hasAddress) }
    }
    if (request.path === 'cities') {
      return { data: [{ id: 1, name: 'الرياض' }] }
    }
    if (request.method === 'POST' && request.path === 'cart/availability-requests') {
      return { status: 201, data: { reference: '9KGU7Q8WJU', items: [] } }
    }
    if (request.method === 'POST' && request.path === 'cart/purchases') {
      return { status: 201, data: { reference: '7KQ2M9XH4P', items: [] } }
    }
    return { data: cartOf(items) }
  })
}

async function mountCart() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/cart', name: 'cart', component: Page },
      { path: '/orders', name: 'orders', component: Page },
      { path: '/checkout/payment', name: 'checkout-payment', component: Page },
      { path: '/account/addresses', name: 'account-addresses', component: Page },
    ],
  })
  await router.replace('/cart')
  const wrapper = mount(CartView, {
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

function button(wrapper: VueWrapper, label: string) {
  return wrapper.findAll('button').find((candidate) => candidate.text() === label)!
}

function dialogButton(label: string): HTMLButtonElement {
  const buttons = [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
  return buttons.find((candidate) => candidate.textContent?.includes(label))!
}

const posts = (requests: RecordedRequest[], path: string) =>
  requests.filter((request) => request.method === 'POST' && request.path === path)

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions | boolean) => void>()
})

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
})

describe('cart page', () => {
  it('sends the availability request without a delivery address (C-159), then opens that order', async () => {
    const { requests } = useCartServer([line(1, false)], false)
    const { wrapper, router } = await mountCart()

    await button(wrapper, 'طلب تأكيد التوفر').trigger('click')
    await flushPromises()

    expect(posts(requests, 'cart/availability-requests')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('أضف عنوان التوصيل قبل المتابعة')
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      'تم ارسال الطلب لجميع الموردين',
    )
    dialogButton('متابعة حالة الطلب').click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/orders?order=9KGU7Q8WJU')
  })

  it('asks for the delivery address before buying an all-in-stock cart', async () => {
    const { requests } = useCartServer([line(1, true)], false)
    const { wrapper } = await mountCart()

    await button(wrapper, 'اتمام الشراء').trigger('click')
    await flushPromises()

    expect(posts(requests, 'cart/purchases')).toHaveLength(0)
    expect(wrapper.text()).toContain('أضف عنوان التوصيل قبل المتابعة')
  })

  it('asks for the delivery address at the buy step of a mixed cart', async () => {
    const { requests } = useCartServer([line(1, true), line(2, false)], false)
    const { wrapper } = await mountCart()

    await button(wrapper, 'دفع المنتجات المتوفرة حاليا').trigger('click')
    await flushPromises()
    dialogButton('المتابعة للدفع').click()
    await flushPromises()

    expect(posts(requests, 'cart/purchases')).toHaveLength(0)
    expect(wrapper.text()).toContain('أضف عنوان التوصيل قبل المتابعة')
  })

  it('buys a mixed cart once the account has an address', async () => {
    const { requests } = useCartServer([line(1, true), line(2, false)], true)
    const { wrapper, router } = await mountCart()

    await button(wrapper, 'دفع المنتجات المتوفرة حاليا').trigger('click')
    await flushPromises()
    dialogButton('المتابعة للدفع').click()
    await flushPromises()

    expect(posts(requests, 'cart/purchases')).toHaveLength(1)
    expect(router.currentRoute.value.fullPath).toBe('/checkout/payment?order=7KQ2M9XH4P')
  })
})
