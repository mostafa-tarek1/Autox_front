import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import CartItemCard from '@/components/shop/CartItemCard.vue'
import { initialCartItems } from '@/mocks/shop'
import { i18n } from '@/plugins/i18n'

function mountLine(available: boolean) {
  return mount(CartItemCard, {
    props: { item: { ...initialCartItems[0]!, available, inStock: available } },
    global: { plugins: [i18n] },
  })
}

describe('CartItemCard', () => {
  it('marks a stopped offer «غير متاحة» and offers only its removal', async () => {
    const line = mountLine(false)

    expect(line.text()).toContain('غير متاحة')
    expect(line.find('[role="group"]').exists()).toBe(false)
    await line.get('button').trigger('click')
    expect(line.emitted('remove')).toHaveLength(1)
  })

  it('keeps the price and quantity on an available line', () => {
    const line = mountLine(true)

    expect(line.text()).not.toContain('غير متاحة')
    expect(line.find('[role="group"]').exists()).toBe(true)
  })

  it('takes an available line out from the minus at 1 (quantity 0)', async () => {
    const line = mount(CartItemCard, {
      props: { item: { ...initialCartItems[0]!, available: true, inStock: true, quantity: 1 } },
      global: { plugins: [i18n] },
    })
    const minus = line.get('[role="group"] button')

    expect(minus.attributes('disabled')).toBeUndefined()
    await minus.trigger('click')
    expect(line.emitted('update:quantity')).toEqual([[0]])
  })
})
