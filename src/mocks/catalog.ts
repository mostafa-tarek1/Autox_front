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
import { brandNames, partNames, supplierName } from '@/mocks/names'
import type { CarBrand, PartOrigin, Product } from '@/types/catalog'

const defaultOrigins: CarBrand['origins'] = [
  { origin: 'original', count: 300 },
  { origin: 'korean', count: 300 },
  { origin: 'japanese', count: 300 },
  { origin: 'chinese', count: 300 },
]

export const carBrands: CarBrand[] = [
  {
    id: 'hyundai',
    name: brandNames.hyundai,
    logo: hyundai,
    fromYear: 2000,
    origins: defaultOrigins,
  },
  {
    id: 'mercedes',
    name: brandNames.mercedes,
    logo: mercedes,
    fromYear: 2000,
    origins: defaultOrigins,
  },
  { id: 'toyota', name: brandNames.toyota, logo: toyota, fromYear: 2000, origins: defaultOrigins },
  { id: 'kia', name: brandNames.kia, logo: kia, fromYear: 2000, origins: defaultOrigins },
  { id: 'bmw', name: brandNames.bmw, logo: bmw, fromYear: 2000, origins: defaultOrigins },
  { id: 'nissan', name: brandNames.nissan, logo: nissan, fromYear: 2000, origins: defaultOrigins },
  { id: 'isuzu', name: brandNames.isuzu, logo: isuzu, fromYear: 2000, origins: defaultOrigins },
  { id: 'ford', name: brandNames.ford, logo: ford, fromYear: 2000, origins: defaultOrigins },
  { id: 'opel', name: brandNames.opel, logo: opel, fromYear: 2000, origins: defaultOrigins },
]

function product(
  index: number,
  origin: PartOrigin,
  price: number,
  supplierNumber: number,
  extra: Partial<Product> = {},
): Product {
  return {
    id: `part-${index}`,
    title: partNames.isuzuFender,
    partNumber: '04465-0K240',
    supplier: supplierName(supplierNumber),
    brandLogo: hyundai,
    origin,
    price,
    ...extra,
  }
}

const alternativeParts: Product[] = [1, 2].map((index) => ({
  id: `alt-${index}`,
  title: partNames.isuzuPiston,
  partNumber: '04465-0K240',
  supplier: supplierName(8),
  brandLogo: hyundai,
  origin: 'chinese',
  price: 200,
  highlight: 'cheapest',
}))

/** Mirrors the Home frame: cheapest offer first (with alternatives), then suppliers 2–9. */
export const searchResults: Product[] = [
  product(1, 'korean', 160, 1, {
    highlight: 'cheapest',
    discounted: true,
    alternatives: alternativeParts,
  }),
  product(2, 'original', 200, 2),
  product(3, 'original', 200, 2),
  product(4, 'taiwanese', 200, 3),
  ...[4, 5, 6, 7, 8, 9].map((supplier, index) => product(index + 5, 'original', 200, supplier)),
]

export const recentSearches: string[] = ['04465-0K240', '04465-0K240']

/** Offers page (Figma "العروض" 1167:8555): discounted parts, 15 per page. */
export const offerProducts: Product[] = Array.from({ length: 15 }, (_, index) =>
  product(index + 100, 'original', 150, 2, { id: `offer-${index + 1}`, discounted: true }),
)

/** Total discounted parts shown in the offers header ("500 قطعة في العروض"). */
export const offerProductsTotal = 500

/** "اقتراحات أخرى" under the not-available message (Figma "غير متوفر" 1167:10667). */
export const unavailableSuggestions: Product[] = [1, 2].map((index) =>
  product(index + 200, 'original', 200, 2, { id: `suggestion-${index}` }),
)
