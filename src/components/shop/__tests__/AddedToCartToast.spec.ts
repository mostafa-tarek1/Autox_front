import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import AddedToCartToast from '@/components/shop/AddedToCartToast.vue'
import { useAddedToCartToast } from '@/components/shop/useAddedToCartToast'
import { i18n } from '@/plugins/i18n'

afterEach(() => {
  useAddedToCartToast().isVisible.value = false
})

describe('AddedToCartToast', () => {
  it('takes its shadow from the theme tokens, not a raw colour', async () => {
    const toast = mount(AddedToCartToast, { global: { plugins: [i18n] }, attachTo: document.body })
    useAddedToCartToast().isVisible.value = true
    await nextTick()

    const status = document.body.querySelector<HTMLElement>('[role="status"]')!
    expect(status.textContent).toContain('تم اضافة المنتج للسلة بنجاح')
    expect(status.classList).toContain('shadow-soft')
    expect(status.className).not.toMatch(/rgb|#[0-9a-f]{3,8}/i)
    toast.unmount()
  })
})
