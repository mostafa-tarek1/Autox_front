import type { LocalizedText } from '@/composables/useLocalizedText'

/** «أصلي» (original, OEM) or «تجاري» (aftermarket); the API's `part_type`. */
export type PartType = 'original' | 'aftermarket'

export const PART_TYPES: readonly PartType[] = ['original', 'aftermarket']

/** Country of origin of a part (the API's `origin_country_id`), shown next to the type. */
export interface OriginCountry {
  id: string
  name: LocalizedText
}

/** Highlights the API will flag on a search result. */
export type ProductHighlight = 'cheapest' | 'matchesRequest'

export interface CarBrand {
  id: string
  name: LocalizedText
  /** Empty when the API does not send one (it sends brand names only). */
  logo: string
  /** How many parts the brand has: the number beside its name («2000» in the design). */
  partsCount?: number
  /**
   * The types and countries of origin to filter by. Counts per brand are not in the API yet: the
   * filter shows them only when known.
   */
  partTypes: Array<{ type: PartType; count?: number }>
  countries: Array<{ countryId: string; name?: LocalizedText; count?: number }>
}

/**
 * The search sidebar filter: a brand, then optionally a type and a country of origin. Sent as
 * `car_brand_id`, `part_type` and `origin_country_id`.
 */
export interface CatalogFilter {
  brandId: string
  partType: PartType | null
  countryId: string | null
}

export interface Product {
  /** The offer id as a string (the API's `offers[].id`), or `part-<id>` for a part-level card. */
  id: string
  /** The API's offer id, which the cart adds (`POST cart/items`). */
  offerId?: number
  /** The API's part id: a part-level card (alternative) adds its cheapest offer. */
  partId?: number
  title: LocalizedText
  partNumber: string
  /** Opaque key of the supplier: groups the cart lines, never shown to the trader. */
  supplierId: string
  /** The trader sees «الشركة رقم N», never the supplier's name; N comes with the search result. */
  supplierPosition: number
  /** Empty when the API does not send one (it sends no logos). */
  brandLogo: string
  brandName?: LocalizedText
  type: PartType
  countryId: string
  /** The country's name as the API sends it (it sends no country id on a part). */
  countryName?: LocalizedText
  price: number
  /** The API's `in_stock`: the offer can be bought straight away (spec 020). */
  inStock?: boolean
  /**
   * A supplier discount runs on this offer: the "عليها خصم" chip (the API's `discounted` /
   * `has_discount`). The trader never gets the price before the discount (C-270).
   */
  discounted?: boolean
  highlight?: ProductHighlight
  /** Other suppliers' parts that can replace this one (Figma "القطع البديلة"). */
  alternatives?: Product[]
}

export type SortOption = 'priceAsc' | 'mostRequested' | 'originalOnly'
