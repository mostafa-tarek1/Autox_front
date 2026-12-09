/**
 * Supplier dashboard — spare parts. The screens read the supplier's catalogue from the API
 * (src/services/api/supplier/products.ts); what is left here has no API yet.
 */
import type { LocalizedText } from '@/composables/useLocalizedText'
import { brandNames, type BrandId } from '@/mocks/names'

/**
 * The car brands the manual add offers («ماركة السيارة»). `POST supplier/parts` takes the brand as
 * a name it matches against the platform's brands, and no supplier endpoint lists them.
 */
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
