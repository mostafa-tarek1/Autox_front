import {
  fetchOffers,
  toSupplierProduct,
  type SupplierOffer,
  type SupplierProduct,
} from '@/services/api/supplier/products'
import type { PartType } from '@/types/catalog'

/**
 * The offers the products screens last read, so the edit page opens on the row the supplier
 * picked without asking again: the API has no `GET supplier/offers/{id}`. Filled in the browser
 * only (from the list's calls), never while pre-rendering.
 */
const known = new Map<number, SupplierProduct>()

export function rememberOffers(offers: SupplierOffer[]): SupplierProduct[] {
  return offers.map((offer) => {
    const product = toSupplierProduct(offer)
    known.set(product.id, product)
    return product
  })
}

export function forgetOffer(id: number): void {
  known.delete(id)
}

/**
 * The offer with this id: the one the list read, or else searched for by its part number (the
 * edit link carries it, so a reload still finds the offer).
 */
export async function findOffer(id: number, partNumber?: string): Promise<SupplierProduct | null> {
  const cached = known.get(id)
  if (cached) {
    return cached
  }
  if (!partNumber) {
    return null
  }
  const { offers } = await fetchOffers(1, partNumber)
  rememberOffers(offers)
  return known.get(id) ?? null
}

/** What the add / edit form gives: brand and origin as the names the API matches. */
export interface ProductDraft {
  partNumber: string
  name: string
  type: PartType
  brand: string
  origin: string
  /** As typed, already checked: «100», «99.5». */
  price: string
  quantity: number | null
  /** The catalogue part with this number, when there is one: an offer is added on it. */
  partId: number | null
}
