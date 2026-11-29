import { describe, expect, it } from 'vitest'

import { useSupplierProducts } from '@/components/dashboard/products/useSupplierProducts'

const draft = {
  partNumber: 'TEST-1',
  name: 'Test part',
  origin: 'original',
  brandId: 'toyota',
  countryId: 'taiwan',
  price: 50,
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
    store.addAlternative(main.id, { ...draft, partNumber: 'ALT-1', origin: 'chinese' })

    expect(store.alternativesOf(main.id).map((part) => [part.partNumber, part.origin])).toEqual([
      ['ALT-1', 'chinese'],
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

  it('skips Excel rows flagged as invalid', () => {
    const store = useSupplierProducts()
    const before = store.products.value.length
    store.addFromExcel([
      { partNumber: 'OK-1', name: 'Good row', origin: 'original', price: 10 },
      { partNumber: 'BAD-1', name: 'Bad row', origin: 'original', price: 10, invalid: true },
    ])

    expect(store.products.value.length).toBe(before + 1)
    expect(store.products.value[0]?.partNumber).toBe('OK-1')
  })
})
