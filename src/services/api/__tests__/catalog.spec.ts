import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  filtersToBrands,
  loadResultCards,
  searchParts,
  SORT_PARAM,
  type CatalogFilters,
  type CatalogOffer,
  type PartInfo,
  type PartSummary,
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
  it('gives each brand its logo, its parts count and the types and countries it has parts in', () => {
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
    expect(SORT_PARAM).toEqual({
      priceAsc: 'price',
      mostRequested: 'popular',
      originalOnly: 'original',
    })
  })

  describe('result cards', () => {
    const money = (total: number) => ({ before_vat: '0.00', vat: '0.00', total: total.toFixed(2) })
    const info = (id: number): PartInfo => ({
      id,
      number: `P-${id}`,
      name: `قطعة ${id}`,
      type: 'original',
      type_label: 'أصلي',
      brand: 'تويوتا',
      brand_logo: null,
      origin: 'اليابان',
    })
    const offer = (id: number, position: number): CatalogOffer => ({
      id,
      label: `المورد ${position}`,
      position,
      price: money(100 * position),
      in_stock: true,
      discounted: false,
      alternatives: [],
    })
    const part = (id: number, offers?: CatalogOffer[]): PartSummary => ({
      ...info(id),
      lowest_price: money(100),
      offers_count: offers?.length ?? 1,
      has_stock: true,
      has_discount: false,
      ...(offers ? { offers } : {}),
    })

    it("builds one card per offer from the search's own offers, with no request (bug 31)", async () => {
      const { requests } = useFakeApi(() => ({ status: 500 }))

      const cards = await loadResultCards([part(1, [offer(11, 1), offer(12, 2)]), part(2, [])])

      expect(requests).toEqual([])
      expect(cards.map((card) => [card.partId, card.offerId, card.supplierPosition])).toEqual([
        [1, 11, 1],
        [1, 12, 2],
      ])
    })

    it("reads a part's page only when the search sent no offers (an older server)", async () => {
      const { requests } = useFakeApi((request) =>
        request.path === 'catalog/parts/2'
          ? { data: { part: info(2), offers: [offer(21, 1)] } }
          : { status: 404 },
      )

      const cards = await loadResultCards([part(1, [offer(11, 1)]), part(2)])

      expect(requests.map((request) => request.path)).toEqual(['catalog/parts/2'])
      expect(cards.map((card) => card.offerId)).toEqual([11, 21])
    })
  })
})
