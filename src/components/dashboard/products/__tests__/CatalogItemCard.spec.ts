import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import CatalogItemCard from '@/components/dashboard/products/CatalogItemCard.vue'
import { i18n } from '@/plugins/i18n'
import type { CatalogPart } from '@/services/api/supplier/products'

const part: CatalogPart = {
  id: 12,
  number: '81110-06A40',
  name: 'شمعة أمامية يسار',
  type: 'original',
  type_label: 'أصلي',
  brand: 'تويوتا',
  origin: 'اليابان',
  status: 'active',
  status_label: 'نشطة',
  my_offer_id: null,
}

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/dashboard/products/new',
      name: 'dashboard-product-new',
      component: defineComponent({ render: () => null }),
    },
  ],
})

function mountCard(selected: boolean, props: Record<string, unknown> = {}) {
  return mount(CatalogItemCard, {
    props: { entry: part, selected, price: '0', quantity: '', ...props },
    global: { plugins: [i18n, router] },
  })
}

describe('CatalogItemCard', () => {
  it('shows the part the API sends, with its country name', () => {
    const text = mountCard(false).text()

    expect(text).toContain('شمعة أمامية يسار')
    expect(text).toContain('81110-06A40')
    expect(text).toContain('اليابان')
  })

  it('asks for the optional quantity beside the price once the part is picked', () => {
    expect(mountCard(true).text()).toContain('الكمية المتوفرة (اختياري)')
    expect(mountCard(false).text()).not.toContain('الكمية المتوفرة')
  })

  it('keeps whole pieces only', async () => {
    const card = mountCard(true)
    await card.find('input[inputmode="numeric"]').setValue('1.5-2')

    expect(card.emitted('update:quantity')).toEqual([['152']])
  })

  it('locks a part the supplier already offers and links to its offer', () => {
    const card = mountCard(false, { entry: { ...part, my_offer_id: 31 }, offered: true })

    expect(card.get('input[type="checkbox"]').attributes('disabled')).toBeDefined()
    expect(card.text()).toContain('لديك عرض على هذه القطعة.')
    expect(card.get('a').attributes('href')).toBe('/dashboard/products/new?id=31')
  })

  it('says an alternative the supplier offers already gets the price typed', () => {
    const card = mountCard(true, { entry: { ...part, my_offer_id: 31 }, updatesOffer: true })

    expect(card.get('input[type="checkbox"]').attributes('disabled')).toBeUndefined()
    expect(card.find('input[inputmode="decimal"]').exists()).toBe(true)
    expect(card.text()).toContain('لديك عرض على هذه القطعة: سيُعدَّل سعره، وكميته إن أدخلتها')
    expect(card.find('a').exists()).toBe(false)
  })

  it("shows the API's refusal of the part under its fields", () => {
    const card = mountCard(true, { error: 'لا يمكن إضافة عرض على هذه القطعة.' })
    const price = card.get('input[inputmode="decimal"]')

    expect(price.attributes('aria-invalid')).toBe('true')
    const message = card.get(`[id="${price.attributes('aria-describedby')}"]`)
    expect(message.text()).toBe('لا يمكن إضافة عرض على هذه القطعة.')
  })
})
