/**
 * Local mock data for the UI phase. Replaced by API calls once the backend endpoints are wired.
 */
import bmw from '@/assets/images/car-brands/bmw.webp'
import ford from '@/assets/images/car-brands/ford.webp'
import hyundai from '@/assets/images/car-brands/hyundai.webp'
import isuzu from '@/assets/images/car-brands/isuzu.webp'
import kia from '@/assets/images/car-brands/kia.webp'
import mercedes from '@/assets/images/car-brands/mercedes.webp'
import nissan from '@/assets/images/car-brands/nissan.webp'
import opel from '@/assets/images/car-brands/opel.webp'
import toyota from '@/assets/images/car-brands/toyota.webp'
import { brandNames, countryNames, partNames, type CountryId } from '@/mocks/names'
import type { CarBrand, OriginCountry, PartType, Product } from '@/types/catalog'

/** Countries of origin (the API's origin countries list). */
export const originCountries: OriginCountry[] = (Object.keys(countryNames) as CountryId[]).map(
  (id) => ({ id, name: countryNames[id] }),
)

export function findOriginCountry(id: string | null | undefined): OriginCountry | undefined {
  return originCountries.find((country) => country.id === id)
}

const defaultPartTypes: CarBrand['partTypes'] = [
  { type: 'original', count: 300 },
  { type: 'aftermarket', count: 900 },
]

const defaultCountries: CarBrand['countries'] = [
  { countryId: 'japan', count: 300 },
  { countryId: 'korea', count: 300 },
  { countryId: 'china', count: 300 },
  { countryId: 'taiwan', count: 300 },
]

function brand(id: keyof typeof brandNames, logo: string): CarBrand {
  return {
    id,
    name: brandNames[id],
    logo,
    fromYear: 2000,
    partTypes: defaultPartTypes,
    countries: defaultCountries,
  }
}

export const carBrands: CarBrand[] = [
  brand('hyundai', hyundai),
  brand('mercedes', mercedes),
  brand('toyota', toyota),
  brand('kia', kia),
  brand('bmw', bmw),
  brand('nissan', nissan),
  brand('isuzu', isuzu),
  brand('ford', ford),
  brand('opel', opel),
]

function product(
  index: number,
  type: PartType,
  countryId: CountryId,
  price: number,
  supplierPosition: number,
  extra: Partial<Product> = {},
): Product {
  return {
    id: `part-${index}`,
    title: partNames.isuzuFender,
    partNumber: '04465-0K240',
    supplierId: `supplier-${supplierPosition}`,
    supplierPosition,
    brandLogo: hyundai,
    type,
    countryId,
    price,
    ...extra,
  }
}

const alternativeParts: Product[] = [1, 2].map((index) => ({
  id: `alt-${index}`,
  title: partNames.isuzuPiston,
  partNumber: '04465-0K240',
  supplierId: 'supplier-8',
  supplierPosition: 8,
  brandLogo: hyundai,
  type: 'aftermarket',
  countryId: 'china',
  price: 200,
  highlight: 'cheapest',
}))

/**
 * Mirrors the Home frame: cheapest offer first (with alternatives), then suppliers 2–9. Some
 * suppliers gave a quantity (`stockQuantity`), so the cart can buy those parts straight away.
 */
export const searchResults: Product[] = [
  product(1, 'aftermarket', 'korea', 160, 1, {
    highlight: 'cheapest',
    priceBefore: 200,
    stockQuantity: 5,
    alternatives: alternativeParts,
  }),
  product(2, 'original', 'japan', 200, 2, { stockQuantity: 10 }),
  product(3, 'original', 'japan', 200, 2, { stockQuantity: 2 }),
  product(4, 'aftermarket', 'taiwan', 200, 3),
  ...[4, 5, 6, 7, 8, 9].map((supplier, index) =>
    product(index + 5, 'original', 'japan', 200, supplier),
  ),
]

export const recentSearches: string[] = ['04465-0K240', '04465-0K240']

/** Offers page (Figma "العروض" 1167:8555): discounted parts, 15 per page. */
export const offerProducts: Product[] = Array.from({ length: 15 }, (_, index) =>
  product(index + 100, 'original', 'japan', 150, 2, {
    id: `offer-${index + 1}`,
    priceBefore: 200,
  }),
)

/** Total discounted parts shown in the offers header ("500 قطعة في العروض"). */
export const offerProductsTotal = 500

/** "اقتراحات أخرى" under the not-available message (Figma "غير متوفر" 1167:10667). */
export const unavailableSuggestions: Product[] = [1, 2].map((index) =>
  product(index + 200, 'original', 'japan', 200, 2, { id: `suggestion-${index}` }),
)
