import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import ProductForm from '@/components/dashboard/products/ProductForm.vue'
import { i18n } from '@/plugins/i18n'
import type { CatalogFilters, SupplierProduct } from '@/services/api/supplier/products'

const product: SupplierProduct = {
  id: 31,
  partId: 12,
  partNumber: '04465-0K240',
  name: 'رفرف',
  type: 'original',
  typeLabel: 'أصلي',
  brand: 'تويوتا',
  origin: 'اليابان',
  partStatus: 'active',
  price: 100,
  priceText: '100.00',
  quantity: 8,
  reservedQuantity: 0,
  available: true,
  discount: null,
}

const filters: CatalogFilters = {
  part_types: [
    { value: 'original', label: 'Original' },
    { value: 'aftermarket', label: 'Aftermarket' },
  ],
  car_brands: [
    { id: 1, name: 'تويوتا', logo: null },
    { id: 2, name: 'Hyundai', logo: 'https://api.test/storage/hyundai.png' },
  ],
  origin_countries: [
    { id: 3, name: 'اليابان' },
    { id: 4, name: 'الصين' },
  ],
}

const mounted: VueWrapper[] = []

function mountForm(
  reserved: number,
  initial: SupplierProduct | null = product,
  extra: Record<string, unknown> = {},
) {
  const wrapper = mount(ProductForm, {
    props: { initial, edit: Boolean(initial), reserved, submitLabel: 'تعديل', ...extra },
    global: { plugins: [i18n] },
  })
  mounted.push(wrapper)
  return wrapper
}

/** The catalogue answering every `number` lookup with `found`, or with nothing. */
function catalogue(found: unknown = null) {
  return useFakeApi(
    () => ({
      data: {
        parts: found ? [found] : [],
        meta: { current_page: 1, last_page: 1, total: found ? 1 : 0 },
      },
    }),
    { supplier: { getToken: () => 'supplier-token' } },
  )
}

function optionLabels(form: VueWrapper, index: number): string[] {
  const select = form.findAll('select')[index]!.element as HTMLSelectElement
  return [...select.options].map((option) => option.text.trim())
}

function selectedLabel(form: VueWrapper, index: number): string {
  const select = form.findAll('select')[index]!.element as HTMLSelectElement
  return select.options[select.selectedIndex]!.text.trim()
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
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

    expect((form.get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe(
      '100.00',
    )
    expect(selectedLabel(form, 1)).toBe('ماليزيا')
    expect(selectedLabel(form, 2)).toBe('تويوتا')
  })

  it('saves an edit of a part the admin has not classified yet', async () => {
    const form = mountForm(0, {
      ...product,
      type: null,
      typeLabel: null,
      brand: null,
      origin: null,
    })

    await form.get('form').trigger('submit')

    expect(form.emitted('submit')).toEqual([
      [
        {
          partNumber: '04465-0K240',
          name: 'رفرف',
          type: null,
          brandId: null,
          countryId: null,
          price: '100.00',
          quantity: 8,
          partId: null,
        },
      ],
    ])
  })

  it('picks the type, country and brand from the API lists, and gives their ids', async () => {
    const { requests } = catalogue()
    const form = mountForm(0, null, { filters })

    expect(optionLabels(form, 0)).toEqual(['اختر', 'Original', 'Aftermarket'])
    expect(optionLabels(form, 1)).toEqual(['اختر', 'اليابان', 'الصين'])
    expect(optionLabels(form, 2)).toEqual(['اختر', 'تويوتا', 'Hyundai'])
    // Nothing is picked for the supplier.
    expect(selectedLabel(form, 1)).toBe('اختر')
    expect(selectedLabel(form, 2)).toBe('اختر')

    await form.get('form').trigger('submit')
    expect(form.text()).toContain('يرجى اختيار بلد الصنع')
    expect(form.text()).toContain('يرجى اختيار ماركة السيارة')
    expect(form.emitted('submit')).toBeUndefined()

    vi.useFakeTimers()
    await form.findAll('input')[0]!.setValue('NEW-1')
    vi.advanceTimersByTime(400)
    await flushPromises()
    await form.findAll('input')[1]!.setValue('رفرف أمامي')
    const selects = form.findAll('select')
    await selects[0]!.setValue('aftermarket')
    await selects[1]!.setValue(4)
    await selects[2]!.setValue(2)
    await form.get('input[inputmode="decimal"]').setValue('120')
    await form.get('form').trigger('submit')

    expect(requests.map((request) => request.path)).toEqual(['supplier/catalog/parts?number=NEW-1'])
    expect(form.emitted('submit')).toEqual([
      [
        {
          partNumber: 'NEW-1',
          name: 'رفرف أمامي',
          type: 'aftermarket',
          brandId: 2,
          countryId: 4,
          price: '120',
          quantity: null,
          partId: null,
        },
      ],
    ])
  })

  it('says when the lists could not be read, and asks for them again', async () => {
    const form = mountForm(0, null, { filtersFailed: true })

    expect(form.get('[role="alert"]').text()).toContain(
      'تعذر تحميل قوائم النوع وبلد الصنع وماركة السيارة',
    )
    await form.get('[role="alert"] button').trigger('click')
    expect(form.emitted('retryFilters')).toEqual([[]])

    await form.setProps({ filtersFailed: false, filters })
    expect(form.find('[role="alert"]').exists()).toBe(false)
    expect(optionLabels(form, 2)).toEqual(['اختر', 'تويوتا', 'Hyundai'])
  })

  it('takes name, type, country and brand from the catalogue part with the typed number', async () => {
    const { requests } = catalogue({
      id: 12,
      number: '04465-0K240',
      name: 'رفرف',
      type: 'aftermarket',
      type_label: 'تجاري',
      brand: 'hyundai',
      origin: 'ماليزيا',
      status: 'active',
      status_label: 'نشطة',
      my_offer_id: null,
    })
    vi.useFakeTimers()
    const form = mountForm(0, null, { filters })

    await form.findAll('input')[1]!.setValue('اسم كتبته')
    await form.findAll('input')[0]!.setValue('044650k240')
    vi.advanceTimersByTime(400)
    await flushPromises()
    const name = form.findAll('input')[1]!.element as HTMLInputElement
    expect(name.value).toBe('رفرف')
    expect(name.disabled).toBe(true)
    await form.get('input[inputmode="decimal"]').setValue('120.5')
    await form.get('form').trigger('submit')

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/parts?number=044650k240',
    ])
    expect(form.text()).toContain('القطعة موجودة في الكتالوج')
    expect(form.text()).not.toContain('يرجى إدخال اسم القطعة')
    expect(selectedLabel(form, 0)).toBe('Aftermarket')
    // A country the lists lack is shown as the catalogue names it; the brand is the list's entry.
    expect(selectedLabel(form, 1)).toBe('ماليزيا')
    expect(selectedLabel(form, 2)).toBe('Hyundai')
    expect(form.emitted('submit')).toEqual([
      [
        {
          partNumber: '044650k240',
          name: 'رفرف',
          type: null,
          brandId: null,
          countryId: null,
          price: '120.5',
          quantity: null,
          partId: 12,
        },
      ],
    ])

    // Another number: the catalogue's name and own country are not the new part's.
    await form.findAll('input')[0]!.setValue('NEW-9')
    expect(name.value).toBe('اسم كتبته')
    expect(name.disabled).toBe(false)
    expect(selectedLabel(form, 1)).toBe('اختر')
    expect(selectedLabel(form, 2)).toBe('Hyundai')
  })
})
