import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  filtersToBrands,
  searchParts,
  SORT_PARAM,
  type CatalogFilters,
} from '@/services/api/catalog'

const lists: Omit<CatalogFilters, 'car_brands'> = {
  part_types: [
    { value: 'original', label: 'أصلي' },
    { value: 'aftermarket', label: 'تجاري' },
  ],
  origin_countries: [
    { id: 1, name: 'اليابان' },
    { id: 2, name: 'كوريا الجنوبية' },
  ],
}

describe('catalog API', () => {
  it("gives each brand its logo, its parts count and the types and countries it has parts in", () => {
    const [toyota] = filtersToBrands({
      ...lists,
      car_brands: [
        {
          id: 1,
          name: 'تويوتا',
          logo: 'https://example.test/storage/car_brands/logo/toyota.png',
          parts_count: 3,
          part_types: [
            { value: 'original', count: 2 },
            { value: 'aftermarket', count: 1 },
          ],
          origin_countries: [{ id: 1, count: 2 }],
        },
      ],
    })

    expect(toyota).toEqual({
      id: '1',
      name: 'تويوتا',
      logo: 'https://example.test/storage/car_brands/logo/toyota.png',
      partsCount: 3,
      partTypes: [
        { type: 'original', count: 2 },
        { type: 'aftermarket', count: 1 },
      ],
      countries: [{ countryId: '1', name: 'اليابان', count: 2 }],
    })
  })

  it('offers every type and country, without counts, when the server gives none', () => {
    const [brand] = filtersToBrands({
      ...lists,
      car_brands: [{ id: 4, name: 'هيونداي' }],
    })

    expect(brand?.logo).toBe('')
    expect(brand).not.toHaveProperty('partsCount')
    expect(brand?.partTypes).toEqual([{ type: 'original' }, { type: 'aftermarket' }])
    expect(brand?.countries.map((country) => country.countryId)).toEqual(['1', '2'])
  })

  it("sends the design's order as the API's `sort`", async () => {
    const { requests } = useFakeApi(() => ({
      data: { parts: [], suggestions: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    }))

    await searchParts({ search: 'فلتر', sort: SORT_PARAM.mostRequested, page: 1 })

    expect(requests[0]?.url.searchParams.get('sort')).toBe('popular')
    expect(SORT_PARAM).toEqual({ priceAsc: 'price', mostRequested: 'popular', originalOnly: 'original' })
  })
})
