import { api } from '@/services/api/client'
import { amount, type Money, type PageMeta } from '@/services/api/types'
import type { CarBrand, CatalogFilter, PartType, Product, SortOption } from '@/types/catalog'

/**
 * Trader catalog (specs 006, 020, 021): search returns parts, a part's page returns its offers
 * («المورد N», cheapest first), and the offers page returns discounted offers. Names come back in
 * the `Accept-Language` language only, so a language switch fetches again.
 */

export interface CatalogFilters {
  part_types: Array<{ value: PartType; label: string }>
  /**
   * Since spec 023 §12: the brand's logo and, per type and per origin country, how many parts the
   * trader finds (listing only those with parts; names come from the lists above).
   */
  car_brands: Array<{
    id: number
    name: string
    logo?: string | null
    /** The parts the trader finds of this brand: the number the design shows beside its name. */
    parts_count?: number
    part_types?: Array<{ value: PartType; count: number }>
    origin_countries?: Array<{ id: number; count: number }>
  }>
  origin_countries: Array<{ id: number; name: string }>
}

export interface PartInfo {
  id: number
  number: string
  name: string
  type: PartType
  type_label: string
  brand: string
  /** A public URL, or `null` when the brand has no logo (spec 023 §12). */
  brand_logo?: string | null
  origin: string
}

/** A search result: the part with its cheapest offer's price. */
export interface PartSummary extends PartInfo {
  lowest_price: Money
  offers_count: number
  has_stock: boolean
  has_discount: boolean
  /**
   * The part's offers as its page lists them (spec 023, front bug 31): sent with `parts[]` of a
   * search, not with `suggestions` or an offer's `alternatives`, nor by an older server.
   */
  offers?: CatalogOffer[]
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
  /** Cheapest first, most ordered first, or originals first; by part number without it. */
  sort?: 'price' | 'popular' | 'original'
  page?: number
}

/** The design's sort menu as the API's `sort`. */
export const SORT_PARAM: Readonly<Record<SortOption, NonNullable<PartQuery['sort']>>> = {
  priceAsc: 'price',
  mostRequested: 'popular',
  originalOnly: 'original',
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
 * The sidebar filter's brands: each with the types and countries it has parts in, and how many
 * (spec 023 §12). A server without them gets every type and country, without counts.
 */
export function filtersToBrands(filters: CatalogFilters): CarBrand[] {
  const countryNames = new Map(
    filters.origin_countries.map((country) => [country.id, country.name]),
  )
  const allTypes = filters.part_types.map((type) => ({ type: type.value }))
  const allCountries = filters.origin_countries.map((country) => ({
    countryId: String(country.id),
    name: country.name,
  }))
  return filters.car_brands.map((brand) => ({
    id: String(brand.id),
    name: brand.name,
    logo: brand.logo ?? '',
    ...(brand.parts_count === undefined ? {} : { partsCount: brand.parts_count }),
    partTypes:
      brand.part_types?.map((type) => ({ type: type.value, count: type.count })) ?? allTypes,
    countries:
      brand.origin_countries?.map((country) => ({
        countryId: String(country.id),
        name: countryNames.get(country.id),
        count: country.count,
      })) ?? allCountries,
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
 * One supplier's offer as the result cards show it. `id` is the offer id the cart adds. Model
 * years and the origin country id are not in the API: the card shows the country's name.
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
    brandLogo: part.brand_logo ?? '',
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
    brandLogo: part.brand_logo ?? '',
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
 * A page of search results as offer cards, one per offer. The search sends each part's offers
 * (bug 31); a part without them (an older server) has them read from its page, a few at a time.
 */
export async function loadResultCards(parts: PartSummary[], concurrency = 5): Promise<Product[]> {
  const details = new Map<number, PartDetail | null>()
  const missing = parts.filter((part) => !part.offers)
  let next = 0
  async function worker(): Promise<void> {
    while (next < missing.length) {
      const part = missing[next++]
      if (!part) {
        continue
      }
      try {
        details.set(part.id, await fetchPart(part.id))
      } catch {
        details.set(part.id, null)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, worker))
  return parts.flatMap((part) => {
    if (part.offers) {
      const offers = part.offers
      return offers.map((offer) => offerToProduct(part, offer, offers.length))
    }
    const detail = details.get(part.id)
    if (!detail) {
      return [partToProduct(part)]
    }
    return detail.offers.map((offer) => offerToProduct(detail.part, offer, detail.offers.length))
  })
}
