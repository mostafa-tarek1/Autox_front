/**
 * Supplier dashboard — spare parts (Figma "Products" section 976:9917). Mock data for the UI phase;
 * replaced by the supplier catalog API later.
 */
import type { LocalizedText } from '@/composables/useLocalizedText'
import { brandNames, partNames, type BrandId } from '@/mocks/names'
import type { PartType } from '@/types/catalog'

export interface SupplierProduct {
  id: string
  partNumber: string
  name: LocalizedText
  type: PartType
  brandId: string
  /** "بلد الصنع" (Figma 884:15299, added Nov 2026). */
  countryId: string
  /** Price before VAT ("سعر القطعة قبل الضريبة"). */
  price: number
  /**
   * «الكمية المتوفرة», optional. When it covers what a trader asks for, the trader buys straight
   * away; otherwise (or when blank) the trader sends an availability request.
   */
  quantity: number | null
  /**
   * The API's `reserved_quantity`: what direct purchases took off `quantity` and hold until they
   * are paid or lapse (absent = none). Shown to the supplier only, next to what is left, so the
   * smaller number is not mistaken for an error (C-266).
   */
  reservedQuantity?: number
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
  /** The supplier stopped it before its end date; it can be applied again or removed (C-260). */
  stopped?: boolean
}

/** A part already in the catalog: its type, country and brand are fixed for every supplier. */
export interface CatalogEntry {
  id: string
  partNumber: string
  name: LocalizedText
  type: PartType
  countryId: string
  brandId: string
}

/**
 * One row of an uploaded Excel file, in the template's columns: number, name, type, brand,
 * origin, price and the optional quantity.
 */
export interface ExcelImportRow {
  partNumber: string
  name: LocalizedText
  type: PartType
  brandId: string
  countryId: string
  price: number
  quantity: number | null
  /** The row could not be read; it is listed in "يوجد خطأ في الصفوف رقم" and not imported. */
  invalid?: boolean
}

const partName = partNames.isuzuFender
const partNumber = '04465-0K240'

export const supplierProducts: SupplierProduct[] = Array.from({ length: 10 }, (_, index) => ({
  id: `sp-${index + 1}`,
  partNumber,
  name: partName,
  type: 'original',
  brandId: 'toyota',
  countryId: 'japan',
  price: 100,
  quantity: index % 3 === 0 ? null : 10 * (index + 1),
  reservedQuantity: index === 1 ? 2 : 0,
  available: index !== 4,
  offer: index === 1 ? { priceAfter: 80, startsOn: '2026-11-20', endsOn: '2026-12-20' } : undefined,
  alternativeIds: index === 0 ? ['sp-alt-1'] : [],
}))

/** Alternatives are products too; the design's example is an aftermarket part made in China. */
export const alternativeProducts: SupplierProduct[] = [
  {
    id: 'sp-alt-1',
    partNumber,
    name: partName,
    type: 'aftermarket',
    brandId: 'toyota',
    countryId: 'china',
    price: 80,
    quantity: null,
    available: true,
    alternativeIds: [],
  },
]

export const catalogEntries: CatalogEntry[] = Array.from({ length: 7 }, (_, index) => ({
  id: `cat-${index + 1}`,
  partNumber,
  name: partName,
  type: 'original',
  countryId: 'japan',
  brandId: 'toyota',
}))

/** Finds the catalog part with this number (case-insensitive), if the catalog has it. */
export function findCatalogEntry(partNumber: string): CatalogEntry | undefined {
  const needle = partNumber.trim().toLowerCase()
  return needle
    ? catalogEntries.find((entry) => entry.partNumber.toLowerCase() === needle)
    : undefined
}

/**
 * Rows read from an uploaded Excel file ("قمت بإضافة 200 قطعة"); one page of ten is shown. Sheet
 * rows 3 and 6 have errors, as in Figma 976:9925 (row 1 is the heading).
 */
export const excelImportRows: ExcelImportRow[] = Array.from({ length: 200 }, (_, index) => ({
  partNumber,
  name: partName,
  type: 'original',
  brandId: 'toyota',
  countryId: 'japan',
  price: 100,
  quantity: index % 2 === 0 ? 5 : null,
  invalid: index === 1 || index === 4,
}))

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
