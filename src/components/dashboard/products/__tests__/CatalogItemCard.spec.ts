import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import CatalogItemCard from '@/components/dashboard/products/CatalogItemCard.vue'
import { catalogEntries } from '@/mocks/dashboard-products'
import { i18n } from '@/plugins/i18n'

function mountCard(selected: boolean) {
  return mount(CatalogItemCard, {
    props: { entry: catalogEntries[0]!, selected, price: '0', quantity: '' },
    global: { plugins: [i18n] },
  })
}

describe('CatalogItemCard quantity', () => {
  it('asks for the optional quantity beside the price once the part is picked', () => {
    expect(mountCard(true).text()).toContain('الكمية المتوفرة (اختياري)')
    expect(mountCard(false).text()).not.toContain('الكمية المتوفرة')
  })

  it('keeps whole pieces only', async () => {
    const card = mountCard(true)
    await card.find('input[inputmode="numeric"]').setValue('1.5-2')

    expect(card.emitted('update:quantity')).toEqual([['152']])
  })
})
