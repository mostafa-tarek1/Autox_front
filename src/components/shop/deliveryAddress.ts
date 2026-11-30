import { deliveryCities } from '@/mocks/shop'
import type { LocalizedText } from '@/composables/useLocalizedText'

/**
 * "عنوانك بالتفصيل" is filled from the fields above it (Figma comment on the cart: city, district,
 * street and building joined), as the design's placeholder "المنطقة, الشارع, المبني" shows.
 */
export function composeAddressDetails(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ')
}

/** Name of a delivery city by id, for showing a saved address. */
export function deliveryCityName(cityId: string): LocalizedText {
  return deliveryCities.find((city) => city.value === cityId)?.label ?? cityId
}
