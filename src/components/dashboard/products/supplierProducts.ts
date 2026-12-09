import { ApiError } from '@/services/api/client'
import {
  fetchOffer,
  toSupplierProduct,
  type SupplierProduct,
} from '@/services/api/supplier/products'
import type { PartType } from '@/types/catalog'

/**
 * The offer with this id as the edit page shows it (`GET supplier/offers/{id}`), read afresh so a
 * link or a reload opens it too; `null` when it is not one of the supplier's (`404`).
 */
export async function findOffer(id: number): Promise<SupplierProduct | null> {
  try {
    return toSupplierProduct(await fetchOffer(id))
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 404) {
      return null
    }
    throw caught
  }
}

/** What the add / edit form gives. */
export interface ProductDraft {
  partNumber: string
  name: string
  /**
   * The type, and the brand and country ids from `GET supplier/catalog/filters`, for a part the
   * catalogue lacks. `null` when the form shows the catalogue's own instead (a catalogue part, an
   * edit), which are not sent then.
   */
  type: PartType | null
  brandId: number | null
  countryId: number | null
  /** As typed, already checked: «100», «99.5». */
  price: string
  quantity: number | null
  /** The catalogue part with this number, when there is one: an offer is added on it. */
  partId: number | null
}
