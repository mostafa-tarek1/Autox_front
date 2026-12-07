import { computed, ref } from 'vue'

import {
  alternativeProducts,
  supplierProducts,
  type CatalogEntry,
  type ExcelImportRow,
  type ProductOffer,
  type SupplierProduct,
} from '@/mocks/dashboard-products'

/**
 * In-memory supplier catalog shared by the products screens (list, add, catalog picker, Excel review)
 * until the API exists. Module-level so every screen sees the same list.
 */
const products = ref<SupplierProduct[]>(structuredClone(supplierProducts))
const alternatives = ref<SupplierProduct[]>(structuredClone(alternativeProducts))
let sequence = 0

function nextId(prefix: string): string {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}-${sequence}`
}

/** What the add / edit form sets; the reserved quantity is the platform's, never the supplier's. */
export type ProductDraft = Omit<
  SupplierProduct,
  'id' | 'alternativeIds' | 'available' | 'offer' | 'reservedQuantity'
>

export function useSupplierProducts() {
  const all = computed(() => [...products.value, ...alternatives.value])

  function find(id: string): SupplierProduct | undefined {
    return all.value.find((product) => product.id === id)
  }

  function add(draft: ProductDraft): SupplierProduct {
    const product: SupplierProduct = {
      ...draft,
      id: nextId('sp'),
      available: true,
      alternativeIds: [],
    }
    products.value.unshift(product)
    return product
  }

  function update(id: string, draft: ProductDraft): void {
    const product = products.value.find((entry) => entry.id === id)
    if (product) {
      Object.assign(product, draft)
    }
  }

  function setAvailable(id: string, available: boolean): void {
    const product = find(id)
    if (product) {
      product.available = available
    }
  }

  function setOffer(id: string, offer: ProductOffer): void {
    const product = find(id)
    if (product) {
      product.offer = { ...offer }
    }
  }

  /** Ends a running discount now; the supplier can apply it again or remove it (C-260). */
  function stopOffer(id: string): void {
    const offer = find(id)?.offer
    if (offer) {
      offer.stopped = true
    }
  }

  function removeOffer(id: string): void {
    const product = find(id)
    if (product) {
      delete product.offer
    }
  }

  function remove(id: string): void {
    products.value = products.value.filter((product) => product.id !== id)
  }

  /** A catalog part keeps the catalog's type, country and brand; the supplier sets the price. */
  function addFromCatalog(
    entries: Array<CatalogEntry & { price: number; quantity: number | null }>,
  ): void {
    for (const { id: _id, ...entry } of entries) {
      add(entry)
    }
  }

  function addFromExcel(rows: ExcelImportRow[]): void {
    for (const { invalid, partNumber, name, type, brandId, countryId, price, quantity } of rows) {
      if (!invalid) {
        add({ partNumber, name, type, brandId, countryId, price, quantity })
      }
    }
  }

  function alternativesOf(id: string): SupplierProduct[] {
    const ids = find(id)?.alternativeIds ?? []
    return ids.map(find).filter((product): product is SupplierProduct => Boolean(product))
  }

  function addAlternative(id: string, draft: ProductDraft): void {
    const owner = products.value.find((product) => product.id === id)
    if (!owner) {
      return
    }
    const alternative: SupplierProduct = {
      ...draft,
      id: nextId('sp-alt'),
      available: true,
      alternativeIds: [],
    }
    alternatives.value.push(alternative)
    owner.alternativeIds.push(alternative.id)
  }

  return {
    products,
    find,
    add,
    update,
    setAvailable,
    setOffer,
    stopOffer,
    removeOffer,
    remove,
    addFromCatalog,
    addFromExcel,
    alternativesOf,
    addAlternative,
  }
}
