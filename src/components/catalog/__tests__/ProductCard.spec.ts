import { type DOMWrapper, mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import ProductCard from '@/components/catalog/ProductCard.vue'
import { i18n } from '@/plugins/i18n'
import type { Product } from '@/types/catalog'

const base: Product = {
  id: 'p-1',
  title: 'رفرف ونيت ايسوزو19/23أصلي',
  partNumber: '04465-0K240',
  supplierId: 'supplier-1',
  supplierPosition: 1,
  brandLogo: '',
  type: 'aftermarket',
  countryId: 'korea',
  price: 160,
  highlight: 'cheapest',
}
const alternative: Product = { ...base, id: 'alt-1', title: 'بنز بستم ايسوزو اصلي', price: 200 }

/** Attached to the page so focus, Escape and outside clicks behave as in the browser. */
function mountWithAlternatives(): VueWrapper {
  return mount(ProductCard, {
    props: { product: { ...base, alternatives: [alternative] } },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
}

function increaseButton(wrapper: VueWrapper): DOMWrapper<Element> | undefined {
  return wrapper
    .findAll('[role="dialog"] li button')
    .find((button) => button.attributes('aria-label') === 'زيادة')
}

describe('ProductCard', () => {
  it('shows the alternatives only after the panel is opened', async () => {
    const wrapper = mount(ProductCard, {
      props: { product: { ...base, alternatives: [alternative] } },
      global: { plugins: [i18n] },
    })
    const toggle = wrapper.get('button[aria-expanded]')

    expect(wrapper.text()).not.toContain('بنز بستم ايسوزو اصلي')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('بنز بستم ايسوزو اصلي')
  })

  it('reports quantity changes of an alternative with the alternative part', async () => {
    const wrapper = mount(ProductCard, {
      props: { product: { ...base, alternatives: [alternative] } },
      global: { plugins: [i18n] },
    })
    await wrapper.get('button[aria-expanded]').trigger('click')
    const increase = wrapper
      .findAll('li button')
      .find((button) => button.attributes('aria-label') === 'زيادة')

    await increase!.trigger('click')
    expect(wrapper.emitted('update:alternativeQuantity')).toEqual([[alternative, 1]])
  })

  it('opens the alternatives in a labelled panel over the results and moves focus into it', async () => {
    const wrapper = mountWithAlternatives()
    const toggle = wrapper.get('button[aria-expanded]')

    await toggle.trigger('click')
    await nextTick()
    const panel = document.getElementById(toggle.attributes('aria-controls')!)

    expect(panel?.getAttribute('role')).toBe('dialog')
    expect(panel?.getAttribute('aria-label')).toBe('القطع البديلة لـ 04465-0K240')
    expect(panel?.classList).toContain('absolute')
    expect(document.activeElement).toBe(panel)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).not.toContain('بنز بستم ايسوزو اصلي')
    wrapper.unmount()
  })

  it('closes with ✕ and gives focus back to the row', async () => {
    const wrapper = mountWithAlternatives()
    const toggle = wrapper.get('button[aria-expanded]')
    await toggle.trigger('click')

    await wrapper.get('[role="dialog"] button[aria-label="إغلاق"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle.element)
    wrapper.unmount()
  })

  it('closes on Escape and gives focus back to the row', async () => {
    const wrapper = mountWithAlternatives()
    const toggle = wrapper.get('button[aria-expanded]')
    await toggle.trigger('click')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(toggle.element)
    wrapper.unmount()
  })

  it('stays open while its cards are used and closes on a click outside it', async () => {
    const wrapper = mountWithAlternatives()
    await wrapper.get('button[aria-expanded]').trigger('click')

    await increaseButton(wrapper)!.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)

    await new Promise((resolve) => setTimeout(resolve))
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes when focus moves past it to the next card', async () => {
    const wrapper = mountWithAlternatives()
    await wrapper.get('button[aria-expanded]').trigger('click')
    const next = document.createElement('button')
    document.body.append(next)

    increaseButton(wrapper)!.element.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: next }),
    )
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    next.remove()
    wrapper.unmount()
  })

  it('has no alternatives panel when the part has none', () => {
    const wrapper = mount(ProductCard, { props: { product: base }, global: { plugins: [i18n] } })

    expect(wrapper.find('button[aria-expanded]').exists()).toBe(false)
  })

  it('shows «الشركة رقم N», the type and the country, never the supplier', () => {
    const wrapper = mount(ProductCard, { props: { product: base }, global: { plugins: [i18n] } })

    expect(wrapper.text()).toContain('الشركة رقم 1')
    expect(wrapper.text()).toContain('تجاري')
    expect(wrapper.text()).toContain('كوريا')
  })
})
