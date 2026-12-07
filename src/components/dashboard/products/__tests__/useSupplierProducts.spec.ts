import { describe, expect, it } from 'vitest'

import { useSupplierProducts } from '@/components/dashboard/products/useSupplierProducts'

const draft = {
  partNumber: 'TEST-1',
  name: 'Test part',
  type: 'original',
  brandId: 'toyota',
  countryId: 'taiwan',
  price: 50,
  quantity: null,
} as const

const row = {
  name: 'Row',
  type: 'original',
  brandId: 'toyota',
  countryId: 'japan',
  price: 10,
} as const

describe('useSupplierProducts', () => {
  it('adds new parts to the top of the list and removes them', () => {
    const store = useSupplierProducts()
    const added = store.add({ ...draft })

    expect(store.products.value[0]?.id).toBe(added.id)
    store.remove(added.id)
    expect(store.find(added.id)).toBeUndefined()
  })

  it('attaches alternatives to their main part', () => {
    const store = useSupplierProducts()
    const main = store.add({ ...draft })
    store.addAlternative(main.id, { ...draft, partNumber: 'ALT-1', type: 'aftermarket' })

    expect(store.alternativesOf(main.id).map((part) => [part.partNumber, part.type])).toEqual([
      ['ALT-1', 'aftermarket'],
    ])
  })

  it('lists new parts as available and toggles availability', () => {
    const store = useSupplierProducts()
    const part = store.add({ ...draft })

    expect(part.available).toBe(true)
    store.setAvailable(part.id, false)
    expect(store.find(part.id)?.available).toBe(false)
  })

  it('stores the discount set from "اضافة عرض"', () => {
    const store = useSupplierProducts()
    const part = store.add({ ...draft })
    const offer = { priceAfter: 40, startsOn: '2026-12-01', endsOn: '2026-12-31' }

    store.setOffer(part.id, offer)
    expect(store.find(part.id)?.offer).toEqual(offer)
  })

  it('stops a discount, applies it again, then removes it', () => {
    const store = useSupplierProducts()
    const part = store.add({ ...draft })
    const offer = { priceAfter: 40, startsOn: '2026-12-01', endsOn: '2026-12-31' }
    store.setOffer(part.id, offer)

    store.stopOffer(part.id)
    expect(store.find(part.id)?.offer?.stopped).toBe(true)
    store.setOffer(part.id, offer)
    expect(store.find(part.id)?.offer?.stopped).toBeUndefined()
    store.removeOffer(part.id)
    expect(store.find(part.id)?.offer).toBeUndefined()
  })

  it('skips Excel rows flagged as invalid', () => {
    const store = useSupplierProducts()
    const before = store.products.value.length
    store.addFromExcel([
      { ...row, partNumber: 'OK-1', quantity: 4 },
      { ...row, partNumber: 'BAD-1', quantity: null, invalid: true },
    ])

    expect(store.products.value.length).toBe(before + 1)
    expect(store.products.value[0]).toMatchObject({ partNumber: 'OK-1', quantity: 4 })
  })

  it('keeps the quantity set for each part picked from the catalog', () => {
    const store = useSupplierProducts()
    const entry = { ...row, partNumber: 'CAT-1' }
    store.addFromCatalog([
      { ...entry, id: 'cat-a', quantity: 7 },
      { ...entry, id: 'cat-b', quantity: null },
    ])

    expect(store.products.value.slice(0, 2).map((part) => part.quantity)).toEqual([null, 7])
  })
})
