import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  createPart,
  fetchCatalogFilters,
  fetchCatalogParts,
  fetchOffers,
  findCatalogPart,
} from '@/services/api/supplier/products'

const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }
const emptyPage = (key: 'offers' | 'parts') => ({
  data: { [key]: [], meta: { current_page: 1, last_page: 1, total: 0 } },
})

describe('supplier products (spec 025 §8)', () => {
  it('sends the offers order and search, cut to the 100 characters the API takes', async () => {
    const { requests } = useFakeApi(() => emptyPage('offers'), SUPPLIER)

    await fetchOffers()
    await fetchOffers({ page: 2, search: '  فانوس ', sort: 'highest' })
    await fetchOffers({ search: ` ${'A'.repeat(120)} `, sort: 'lowest' })

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/offers?page=1',
      'supplier/offers?search=فانوس&sort=highest&page=2',
      `supplier/offers?search=${'A'.repeat(100)}&sort=lowest&page=1`,
    ])
  })

  it('sorts the catalogue newest first when asked, by number otherwise', async () => {
    const { requests } = useFakeApi(() => emptyPage('parts'), SUPPLIER)

    await fetchCatalogParts({ search: '06a4' })
    await fetchCatalogParts({ sort: 'newest', page: 3 })

    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/parts?search=06a4&page=1',
      'supplier/catalog/parts?sort=newest&page=3',
    ])
  })

  it('looks a part up by its exact number, without asking for an unreadable one', async () => {
    const part = {
      id: 12,
      number: '81110-06A40',
      name: 'فانوس كامري',
      type: 'original',
      type_label: 'أصلي',
      brand: 'تويوتا',
      origin: 'اليابان',
      status: 'active',
      status_label: 'نشطة',
      my_offer_id: 31,
    }
    const { requests } = useFakeApi(
      (request) =>
        request.url.searchParams.get('number') === '81110 06a40'
          ? { data: { parts: [part], meta: { current_page: 1, last_page: 1, total: 1 } } }
          : emptyPage('parts'),
      SUPPLIER,
    )

    expect(await findCatalogPart(' 81110 06a40 ')).toEqual(part)
    expect(await findCatalogPart('06A40')).toBeNull()
    expect(await findCatalogPart(' -- ')).toBeNull()
    expect(requests.map((request) => request.path)).toEqual([
      'supplier/catalog/parts?number=81110+06a40',
      'supplier/catalog/parts?number=06A40',
    ])
    expect(requests.every((request) => !request.url.searchParams.has('search'))).toBe(true)
  })

  it('reads the lists of the «قطعة جديدة» form', async () => {
    const filters = {
      part_types: [
        { value: 'original', label: 'أصلي' },
        { value: 'aftermarket', label: 'تجاري' },
      ],
      car_brands: [{ id: 1, name: 'تويوتا', logo: null }],
      origin_countries: [{ id: 3, name: 'اليابان' }],
    }
    const { requests } = useFakeApi(() => ({ data: filters }), SUPPLIER)

    expect(await fetchCatalogFilters()).toEqual(filters)
    expect(requests.map((request) => [request.path, request.headers.get('Authorization')])).toEqual(
      [['supplier/catalog/filters', 'Bearer supplier-token']],
    )
  })

  it('posts a new part with the brand and country ids, not their names', async () => {
    const { requests } = useFakeApi(() => ({ status: 201, data: {} }), SUPPLIER)

    await createPart({
      number: 'NEW-1',
      name: 'رفرف أمامي',
      type: 'original',
      car_brand_id: 1,
      origin_country_id: 3,
      price: '120',
      quantity: null,
    })

    expect(requests[0]).toMatchObject({ method: 'POST', path: 'supplier/parts' })
    expect(requests[0]!.body).toEqual({
      number: 'NEW-1',
      name: 'رفرف أمامي',
      type: 'original',
      car_brand_id: 1,
      origin_country_id: 3,
      price: '120',
      quantity: null,
    })
  })
})
