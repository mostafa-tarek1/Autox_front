/**
 * Supplier dashboard — spare parts (Figma "Products" section 976:9917). Mock data for the UI phase;
 * replaced by the supplier catalog API later.
 */
import type { LocalizedText } from '@/composables/useLocalizedText'
import { brandNames, partNames, type BrandId } from '@/mocks/names'
import type { PartOrigin } from '@/types/catalog'

export interface SupplierProduct {
  id: string
  partNumber: string
  name: LocalizedText
  origin: PartOrigin
  brandId: string
  /** "بلد الصنع" (Figma 884:15299, added Nov 2026). */
  countryId: string
  /** Price before VAT ("سعر القطعة قبل الضريبة"). */
  price: number
  /** The "متوفر / غير متوفر" switch in the parts table. */
  available: boolean
  /** Discount set from "اضافة عرض" (Figma "Add offer" 1167:15924). */
  offer?: ProductOffer
  /** Ids of other products offered as alternatives to this one. */
  alternativeIds: string[]
}

export interface ProductOffer {
  priceAfter: number
  /** ISO dates (yyyy-mm-dd). */
  startsOn: string
  endsOn: string
}

export interface CatalogEntry {
  id: string
  partNumber: string
  name: LocalizedText
  origin: PartOrigin
}

export interface ExcelImportRow {
  partNumber: string
  name: LocalizedText
  origin: PartOrigin
  price: number
  /** The row could not be read; it is listed in "يوجد خطأ في الصفوف رقم" and not imported. */
  invalid?: boolean
}

const partName = partNames.isuzuFender
const partNumber = '04465-0K240'

export const supplierProducts: SupplierProduct[] = Array.from({ length: 10 }, (_, index) => ({
  id: `sp-${index + 1}`,
  partNumber,
  name: partName,
  origin: 'original',
  brandId: 'toyota',
  countryId: 'taiwan',
  price: 100,
  available: index !== 4,
  alternativeIds: index === 0 ? ['sp-alt-1'] : [],
}))

/** Alternatives are products too; the design's example is a Chinese part. */
export const alternativeProducts: SupplierProduct[] = [
  {
    id: 'sp-alt-1',
    partNumber,
    name: partName,
    origin: 'chinese',
    brandId: 'toyota',
    countryId: 'china',
    price: 80,
    available: true,
    alternativeIds: [],
  },
]

export const catalogEntries: CatalogEntry[] = Array.from({ length: 7 }, (_, index) => ({
  id: `cat-${index + 1}`,
  partNumber,
  name: partName,
  origin: 'original',
}))

/**
 * Rows read from an uploaded Excel file ("قمت بإضافة 200 قطعة"); one page of ten is shown. Rows 2
 * and 5 have errors, as in Figma 976:9925.
 */
export const excelImportRows: ExcelImportRow[] = Array.from({ length: 200 }, (_, index) => ({
  partNumber,
  name: partName,
  origin: 'original',
  price: 100,
  invalid: index === 1 || index === 4,
}))

export const productOrigins: PartOrigin[] = [
  'original',
  'korean',
  'japanese',
  'chinese',
  'taiwanese',
]

/** "بلد الصنع" options (Figma 884:15299). */
export const productCountries: Array<{ id: string; name: LocalizedText }> = [
  { id: 'taiwan', name: { ar: 'تايوان', en: 'Taiwan', ur: 'تائیوان' } },
  { id: 'china', name: { ar: 'الصين', en: 'China', ur: 'چین' } },
  { id: 'japan', name: { ar: 'اليابان', en: 'Japan', ur: 'جاپان' } },
  { id: 'korea', name: { ar: 'كوريا', en: 'Korea', ur: 'کوریا' } },
  { id: 'germany', name: { ar: 'ألمانيا', en: 'Germany', ur: 'جرمنی' } },
  { id: 'usa', name: { ar: 'الولايات المتحدة', en: 'United States', ur: 'امریکہ' } },
  { id: 'saudi', name: { ar: 'السعودية', en: 'Saudi Arabia', ur: 'سعودی عرب' } },
]

export const productBrands: Array<{ id: BrandId; name: LocalizedText }> = [
  { id: 'toyota', name: brandNames.toyota },
  { id: 'hyundai', name: brandNames.hyundai },
  { id: 'kia', name: brandNames.kia },
  { id: 'nissan', name: brandNames.nissan },
  { id: 'isuzu', name: brandNames.isuzu },
  { id: 'mercedes', name: brandNames.mercedes },
  { id: 'bmw', name: brandNames.bmw },
  { id: 'ford', name: brandNames.ford },
]
