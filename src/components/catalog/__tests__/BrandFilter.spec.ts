import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import BrandFilter from '@/components/catalog/BrandFilter.vue'
import { i18n } from '@/plugins/i18n'
import type { CarBrand, CatalogFilter } from '@/types/catalog'

const brands: CarBrand[] = [
  {
    id: '1',
    name: 'تويوتا',
    logo: '',
    partTypes: [{ type: 'original' }, { type: 'aftermarket' }],
    countries: [{ countryId: '5', name: 'اليابان' }],
  },
  { id: '2', name: 'هيونداي', logo: '', partTypes: [{ type: 'original' }], countries: [] },
]

/** The filter with its `v-model` kept, as the home page holds it. */
function mountFilter() {
  const wrapper: VueWrapper = mount(BrandFilter, {
    props: {
      brands,
      modelValue: null,
      'onUpdate:modelValue': (value: CatalogFilter | null) =>
        wrapper.setProps({ modelValue: value }),
    },
    global: { plugins: [i18n] },
  })
  return wrapper
}

function brandButton(wrapper: VueWrapper, name: string) {
  return wrapper.findAll('button[aria-expanded]').find((button) => button.text().includes(name))!
}

function selections(wrapper: VueWrapper) {
  return wrapper.emitted<[CatalogFilter | null]>('update:modelValue')!.map(([value]) => value)
}

describe('BrandFilter', () => {
  it('filters by a brand alone, opens its options and marks it active', async () => {
    const wrapper = mountFilter()

    await brandButton(wrapper, 'تويوتا').trigger('click')

    expect(selections(wrapper)).toEqual([{ brandId: '1', partType: null, countryId: null }])
    const toyota = brandButton(wrapper, 'تويوتا')
    expect(toyota.attributes('aria-pressed')).toBe('true')
    expect(toyota.attributes('aria-expanded')).toBe('true')
    expect(toyota.classes()).toContain('border-accent')
    expect(wrapper.text()).toContain('أصلي')
  })

  it('clears the filter when the picked brand is picked again', async () => {
    const wrapper = mountFilter()

    await brandButton(wrapper, 'تويوتا').trigger('click')
    await brandButton(wrapper, 'تويوتا').trigger('click')

    expect(selections(wrapper).at(-1)).toBeNull()
    const toyota = brandButton(wrapper, 'تويوتا')
    expect(toyota.attributes('aria-pressed')).toBe('false')
    expect(toyota.attributes('aria-expanded')).toBe('false')
    expect(toyota.classes()).not.toContain('border-accent')
  })

  it('narrows the brand by type, and another brand starts a new filter', async () => {
    const wrapper = mountFilter()

    await brandButton(wrapper, 'تويوتا').trigger('click')
    const original = wrapper.findAll('button[aria-pressed]').find((b) => b.text() === 'أصلي')!
    await original.trigger('click')
    await brandButton(wrapper, 'هيونداي').trigger('click')

    expect(selections(wrapper)).toEqual([
      { brandId: '1', partType: null, countryId: null },
      { brandId: '1', partType: 'original', countryId: null },
      { brandId: '2', partType: null, countryId: null },
    ])
    expect(brandButton(wrapper, 'تويوتا').attributes('aria-pressed')).toBe('false')
    expect(brandButton(wrapper, 'هيونداي').attributes('aria-pressed')).toBe('true')
  })
})
