import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  addAlternatives,
  createOffers,
  createPart,
  fetchAlternatives,
  fetchCatalogFilters,
  fetchCatalogParts,
  fetchOffers,
  findCatalogPart,
  removeAlternative,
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

describe('supplier products (spec 025 §13, §14)', () => {
  it('adds several catalogue parts in one request and reads what was added and refused', async () => {
    const answer = {
      created: [{ id: 301, part: { id: 12 }, price: '150.00', quantity: 4 }],
      rejected: [
        {
          part_id: 19,
          code: 'already_offered',
          reason: 'لديك عرض على هذه القطعة بالفعل؛ عدّله بدل إضافته.',
          offer_id: 77,
        },
      ],
    }
    const { requests } = useFakeApi(() => ({ message: 'أُضيف عرض واحد.', data: answer }), SUPPLIER)

    const reply = await createOffers([
      { part_id: 12, price: '150', quantity: 4 },
      { part_id: 19, price: '80.50' },
    ])

    expect(requests[0]).toMatchObject({ method: 'POST', path: 'supplier/offers/bulk' })
    expect(requests[0]!.body).toEqual({
      offers: [
        { part_id: 12, price: '150', quantity: 4 },
        { part_id: 19, price: '80.50' },
      ],
    })
    expect(reply.message).toBe('أُضيف عرض واحد.')
    expect(reply.data).toEqual(answer)
  })

  it("adds priced alternatives, takes one off, and reads each one's own offer", async () => {
    const alternative = {
      id: 19,
      number: '04152-YZZA6',
      name: 'فلتر زيت',
      type: 'original',
      type_label: 'أصلي',
      brand: 'تويوتا',
      origin: 'اليابان',
      status: 'active',
      status_label: 'نشطة',
      my_offer: { id: 77, price: '80.50', quantity: 4, is_active: false },
    }
    const { requests } = useFakeApi(
      (request) => ({
        message: request.method === 'DELETE' ? 'تمت إزالة البديل.' : 'تم حفظ البدائل.',
        data: { alternatives: request.method === 'DELETE' ? [] : [alternative] },
      }),
      SUPPLIER,
    )

    expect(await fetchAlternatives(5)).toEqual([alternative])
    const added = await addAlternatives(5, [{ part_id: 19, price: '80.50', quantity: 4 }])
    const removed = await removeAlternative(5, 19)

    expect(added.data.alternatives[0]!.my_offer).toEqual(alternative.my_offer)
    expect(removed).toMatchObject({ message: 'تمت إزالة البديل.', data: { alternatives: [] } })
    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      ['GET', 'supplier/offers/5/alternatives', undefined],
      [
        'POST',
        'supplier/offers/5/alternatives',
        { alternatives: [{ part_id: 19, price: '80.50', quantity: 4 }] },
      ],
      ['DELETE', 'supplier/offers/5/alternatives/19', undefined],
    ])
  })

  it('adds a new part as an alternative of one of the offers in the same request', async () => {
    const { requests } = useFakeApi(() => ({ status: 201, data: {} }), SUPPLIER)

    await createPart({
      number: 'NEW-2',
      name: 'فلتر هواء',
      type: 'aftermarket',
      car_brand_id: 1,
      origin_country_id: 3,
      price: '45',
      quantity: 6,
      alternative_for: 5,
    })

    expect(requests[0]!.body).toMatchObject({ number: 'NEW-2', alternative_for: 5 })
  })
})
