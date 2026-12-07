import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ProductForm from '@/components/dashboard/products/ProductForm.vue'
import type { ProductDraft } from '@/components/dashboard/products/useSupplierProducts'
import { i18n } from '@/plugins/i18n'

const part: ProductDraft = {
  partNumber: '04465-0K240',
  name: 'رفرف',
  type: 'original',
  countryId: 'japan',
  brandId: 'toyota',
  price: 100,
  quantity: 8,
}

function mountForm(reserved: number) {
  return mount(ProductForm, {
    props: { initial: part, edit: true, reserved, submitLabel: 'تعديل' },
    global: { plugins: [i18n] },
  })
}

describe('ProductForm quantity', () => {
  it('shows the supplier what is left and what waits for payment', () => {
    expect(mountForm(2).text()).toContain('متاح 8 + محجوز 2 بانتظار الدفع')
  })

  it('shows no reservation line when nothing is reserved', () => {
    expect(mountForm(0).text()).not.toContain('محجوز')
  })
})
