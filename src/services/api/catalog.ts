import { api } from '@/services/api/client'
import { amount, type Money, type PageMeta } from '@/services/api/types'
import type { CarBrand, CatalogFilter, PartType, Product } from '@/types/catalog'

/**
 * Trader catalog (specs 006, 020, 021): search returns parts, a part's page returns its offers
 * («المورد N», cheapest first), and the offers page returns discounted offers. Names come back in
 * the `Accept-Language` language only, so a language switch fetches again.
 */

export interface CatalogFilters {
  part_types: Array<{ value: PartType; label: string }>
  car_brands: Array<{ id: number; name: string }>
  origin_countries: Array<{ id: number; name: string }>
}

export interface PartInfo {
  id: number
  number: string
  name: string
  type: PartType
  type_label: string
  brand: string
  origin: string
}

/** A search result: the part with its cheapest offer's price. */
export interface PartSummary extends PartInfo {
  lowest_price: Money
  offers_count: number
  has_stock: boolean
  has_discount: boolean
}

export interface CatalogOffer {
  id: number
  label: string
  position: number
  price: Money
  in_stock: boolean
  discounted: boolean
  /** Parts the supplier of this offer marked as replacements, each with its lowest price. */
  alternatives: PartSummary[]
}

export interface PartDetail {
  part: PartInfo
  offers: CatalogOffer[]
}

export interface PartSearch {
  parts: PartSummary[]
  /** «هل تقصد هذه؟» when a part number found nothing. */
  suggestions: PartSummary[]
  meta: PageMeta
}

export interface OffersPage {
  offers: Array<Omit<CatalogOffer, 'alternatives'> & { part: PartInfo }>
  meta: PageMeta
}

export interface PartQuery {
  search?: string
  part_type?: PartType | null
  car_brand_id?: number | null
  origin_country_id?: number | null
  page?: number
}

export function fetchCatalogFilters(): Promise<CatalogFilters> {
  return api<CatalogFilters>('catalog/filters')
}

/** 20 per page; filters combine (AND); browsing = filters without `search`. */
export function searchParts(query: PartQuery): Promise<PartSearch> {
  return api<PartSearch>('catalog/parts', { query: { ...query } })
}

/** `404` when the part has no offer the trader can buy. */
export function fetchPart(id: number): Promise<PartDetail> {
  return api<PartDetail>(`catalog/parts/${id}`)
}

/** 15 per page, biggest discount first. */
export function fetchOffers(query: { search?: string; page?: number }): Promise<OffersPage> {
  return api<OffersPage>('catalog/offers', { query: { ...query } })
}

/**
 * The sidebar filter's brands. Types and countries are the same for every brand: the API lists
 * them once, without counts.
 */
export function filtersToBrands(filters: CatalogFilters): CarBrand[] {
  const partTypes = filters.part_types.map((type) => ({ type: type.value }))
  const countries = filters.origin_countries.map((country) => ({
    countryId: String(country.id),
    name: country.name,
  }))
  return filters.car_brands.map((brand) => ({
    id: String(brand.id),
    name: brand.name,
    logo: '',
    partTypes,
    countries,
  }))
}

/** The sidebar selection as search parameters. */
export function filterQuery(filter: CatalogFilter | null): PartQuery {
  if (!filter) {
    return {}
  }
  return {
    car_brand_id: Number(filter.brandId),
    part_type: filter.partType,
    origin_country_id: filter.countryId ? Number(filter.countryId) : null,
  }
}

/**
 * One supplier's offer as the result cards show it. `id` is the offer id the cart adds. Brand
 * logos, model years and the origin country id are not in the API: the card shows the names.
 */
export function offerToProduct(
  part: PartInfo,
  offer: Pick<CatalogOffer, 'id' | 'position' | 'price' | 'in_stock' | 'discounted'> & {
    alternatives?: PartSummary[]
  },
  offersCount = 1,
): Product {
  return {
    id: String(offer.id),
    offerId: offer.id,
    partId: part.id,
    title: part.name,
    partNumber: part.number,
    supplierId: `offer-${offer.id}`,
    supplierPosition: offer.position,
    brandLogo: '',
    brandName: part.brand,
    type: part.type,
    countryId: '',
    countryName: part.origin,
    price: amount(offer.price.total),
    discounted: offer.discounted,
    inStock: offer.in_stock,
    highlight: offer.position === 1 && offersCount > 1 ? 'cheapest' : undefined,
    // An alternative shows its part's lowest price: «اقل سعر», as in the design.
    alternatives: offer.alternatives?.map((part) => ({
      ...partToProduct(part),
      highlight: 'cheapest' as const,
    })),
  }
}

/**
 * A part known only by its lowest price (an alternative, a suggestion): its cheapest offer is
 * «المورد 1» on the part's page, which the cart resolves when the part is added.
 */
export function partToProduct(part: PartSummary): Product {
  return {
    id: `part-${part.id}`,
    partId: part.id,
    title: part.name,
    partNumber: part.number,
    supplierId: `part-${part.id}`,
    supplierPosition: 1,
    brandLogo: '',
    brandName: part.brand,
    type: part.type,
    countryId: '',
    countryName: part.origin,
    price: amount(part.lowest_price.total),
    discounted: part.has_discount,
    inStock: part.has_stock,
  }
}

/**
 * A page of search results as offer cards: each part's offers are read from its page (the search
 * gives the parts only), a few parts at a time.
 */
export async function loadResultCards(parts: PartSummary[], concurrency = 5): Promise<Product[]> {
  const details = Array.from<PartDetail | null>({ length: parts.length }).fill(null)
  let next = 0
  async function worker(): Promise<void> {
    while (next < parts.length) {
      const index = next++
      const part = parts[index]
      if (!part) {
        continue
      }
      try {
        details[index] = await fetchPart(part.id)
      } catch {
        details[index] = null
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, parts.length) }, worker))
  return details.flatMap((detail, index) => {
    const part = parts[index]
    if (!detail) {
      return part ? [partToProduct(part)] : []
    }
    return detail.offers.map((offer) => offerToProduct(detail.part, offer, detail.offers.length))
  })
}
