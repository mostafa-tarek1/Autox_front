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
  logo: string
  /** First model year with parts available. */
  fromYear: number
  /** The brand's parts per type and per country of origin, for the sidebar filter. */
  partTypes: Array<{ type: PartType; count: number }>
  countries: Array<{ countryId: string; count: number }>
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
  id: string
  title: LocalizedText
  partNumber: string
  /** Opaque key of the supplier: groups the cart lines, never shown to the trader. */
  supplierId: string
  /** The trader sees «المورد N», never the supplier's name; N comes with the search result. */
  supplierPosition: number
  brandLogo: string
  type: PartType
  countryId: string
  price: number
  /** Price before the supplier's discount, struck through next to `price` while it runs. */
  priceBefore?: number
  highlight?: ProductHighlight
  /**
   * Quantity the supplier says it holds; absent when the supplier left it blank. A cart line is
   * bought straight away only when this covers the requested quantity.
   */
  stockQuantity?: number
  /** Other suppliers' parts that can replace this one (Figma "القطع البديلة"). */
  alternatives?: Product[]
}

export type SortOption = 'priceAsc' | 'mostRequested' | 'originalOnly'
