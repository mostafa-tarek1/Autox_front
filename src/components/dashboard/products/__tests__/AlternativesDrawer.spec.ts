import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import AlternativesDrawer from '@/components/dashboard/products/AlternativesDrawer.vue'
import { i18n } from '@/plugins/i18n'
import type { OfferAlternative, SupplierProduct } from '@/services/api/supplier/products'

const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }

const product: SupplierProduct = {
  id: 7,
  partId: 17,
  partNumber: '81110-06A17',
  name: 'شمعة أمامية يسار',
  type: 'original',
  typeLabel: 'أصلي',
  brand: 'تويوتا',
  origin: 'اليابان',
  partStatus: 'active',
  price: 1000,
  priceText: '1000.00',
  quantity: 3,
  reservedQuantity: 0,
  available: true,
  discount: null,
}

/** The alternative with its name and country in the request's language. */
function alternative(language: string | null): OfferAlternative {
  const english = language === 'en'
  return {
    id: 19,
    number: '81110-06A19',
    name: english ? 'Front right spark plug' : 'شمعة أمامية يمين',
    type: 'original',
    type_label: english ? 'Original' : 'أصلي',
    brand: english ? 'Toyota' : 'تويوتا',
    origin: english ? 'Japan' : 'اليابان',
    status: 'active',
    status_label: english ? 'Active' : 'نشطة',
    my_offer: null,
  }
}

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  i18n.global.locale.value = 'ar'
})

describe('AlternativesDrawer', () => {
  it('reads the alternatives again in the new language while it is open', async () => {
    const { requests } = useFakeApi(
      (request) => ({
        data: { alternatives: [alternative(request.headers.get('Accept-Language'))] },
      }),
      SUPPLIER,
    )
    const wrapper = mount(AlternativesDrawer, {
      props: { open: false, product },
      global: { plugins: [i18n], stubs: { teleport: true } },
    })
    mounted.push(wrapper)
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(wrapper.findAll('article')[1]!.text()).toContain('شمعة أمامية يمين')

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect(
      requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      ['supplier/offers/7/alternatives', 'ar'],
      ['supplier/offers/7/alternatives', 'en'],
    ])
    const card = wrapper.findAll('article')[1]!
    expect(card.text()).toContain('Front right spark plug')
    expect(card.text()).toContain('Japan')

    // A closed panel reads them when it opens again.
    await wrapper.setProps({ open: false })
    i18n.global.locale.value = 'ar'
    await flushPromises()
    expect(requests).toHaveLength(2)
  })
})
