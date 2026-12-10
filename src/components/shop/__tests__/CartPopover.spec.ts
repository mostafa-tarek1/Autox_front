import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import CartPopover from '@/components/shop/CartPopover.vue'
import { i18n } from '@/plugins/i18n'
import type { ApiCart, ApiCartItem } from '@/services/api/cart'
import { useCartStore } from '@/stores/cart'

const Page = defineComponent({ render: () => null })

function line(id: number, quantity: number): ApiCartItem {
  return {
    id,
    offer_id: id * 10,
    label: 'المورد 1',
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
    in_stock: true,
    unit_price: { before_vat: '86.96', vat: '13.04', total: '100.00' },
    line_total: (100 * quantity).toFixed(2),
  }
}

function cartOf(items: ApiCartItem[]): ApiCart {
  const total = (items.length * 100).toFixed(2)
  return {
    items,
    items_count: items.length,
    totals: { before_vat: total, vat: '0.00', total },
    stock: 'all',
    can_buy_now: items.length > 0,
    can_request: false,
    blockers: [],
  }
}

describe('CartPopover', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('takes an in-stock line out from the minus at 1', async () => {
    let items = [line(1, 1)]
    const { requests } = useFakeApi((request) => {
      if (request.method === 'DELETE' && request.path === 'cart/items/1') {
        items = []
      }
      return { data: cartOf(items) }
    })
    await useCartStore().refresh()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: Page },
        { path: '/cart', name: 'cart', component: Page },
      ],
    })
    const popover = mount(CartPopover, { global: { plugins: [router, i18n] } })

    const minus = popover.get('[role="group"] button')
    expect(minus.attributes('disabled')).toBeUndefined()
    await minus.trigger('click')
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({ method: 'DELETE', path: 'cart/items/1' })
    expect(popover.text()).toContain('سلة المشتريات فارغة')
  })
})
