import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import ProductForm from '@/components/dashboard/products/ProductForm.vue'
import { i18n } from '@/plugins/i18n'
import type { SupplierProduct } from '@/services/api/supplier/products'

const product: SupplierProduct = {
  id: 31,
  partId: 12,
  partNumber: '04465-0K240',
  name: 'رفرف',
  type: 'original',
  typeLabel: 'أصلي',
  brand: 'تويوتا',
  origin: 'اليابان',
  price: 100,
  priceText: '100.00',
  quantity: 8,
  reservedQuantity: 0,
  available: true,
  discount: null,
}

function mountForm(reserved: number, initial: SupplierProduct | null = product) {
  return mount(ProductForm, {
    props: { initial, edit: Boolean(initial), reserved, submitLabel: 'تعديل' },
    global: { plugins: [i18n] },
  })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ProductForm', () => {
  it('shows the supplier what is left and what waits for payment', () => {
    expect(mountForm(2).text()).toContain('متاح 8 + محجوز 2 بانتظار الدفع')
  })

  it('shows no reservation line when nothing is reserved', () => {
    expect(mountForm(0).text()).not.toContain('محجوز')
  })

  it("opens an offer on its price and the part's names from the API", () => {
    const form = mountForm(0, { ...product, origin: 'ماليزيا' })
    const selects = form.findAll('select')

    expect((form.get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe(
      '100.00',
    )
    // A country the app does not list is shown as the API names it.
    expect(selects[1]!.text()).toContain('ماليزيا')
    expect((selects[2]!.element as HTMLSelectElement).value).toBe('toyota')
  })

  it('takes type, country and brand from the catalogue part with the typed number', async () => {
    const { requests } = useFakeApi(
      () => ({
        data: {
          parts: [
            {
              id: 12,
              number: '04465-0K240',
              name: 'رفرف',
              type: 'aftermarket',
              type_label: 'تجاري',
              brand: 'Hyundai',
              origin: 'الصين',
              status: 'active',
              status_label: 'نشطة',
              my_offer_id: null,
            },
          ],
          meta: { current_page: 1, last_page: 1, total: 1 },
        },
      }),
      { supplier: { getToken: () => 'supplier-token' } },
    )
    vi.useFakeTimers()
    const form = mountForm(0, null)

    await form.findAll('input')[0]!.setValue('044650k240')
    vi.advanceTimersByTime(400)
    await flushPromises()
    await form.findAll('input')[1]!.setValue('رفرف')
    await form.get('input[inputmode="decimal"]').setValue('120.5')
    await form.get('form').trigger('submit')

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/parts?search=044650k240&page=1',
    ])
    expect(form.text()).toContain('القطعة موجودة في الكتالوج')
    expect(form.emitted('submit')).toEqual([
      [
        {
          partNumber: '044650k240',
          name: 'رفرف',
          type: 'aftermarket',
          origin: 'China',
          brand: 'Hyundai',
          price: '120.5',
          quantity: null,
          partId: 12,
        },
      ],
    ])
  })
})
