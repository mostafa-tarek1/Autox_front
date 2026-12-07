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

/**
 * What "عنوانك بالتفصيل" becomes after the city, district, street or building change. It is
 * composed from them, except:
 * - when the trader typed the details by hand: their text is kept;
 * - while district, street and building are all empty: the text is kept, so changing only the city
 *   of a saved address does not wipe the saved text.
 */
export function nextAddressDetails(
  current: string,
  city: string | null | undefined,
  parts: string[],
  writtenByHand: boolean,
): string {
  if (writtenByHand || !parts.some((part) => part.trim())) {
    return current
  }
  return composeAddressDetails([city, ...parts])
}

/** Name of a delivery city by id, for showing a saved address. */
export function deliveryCityName(cityId: string): LocalizedText {
  return deliveryCities.find((city) => city.value === cityId)?.label ?? cityId
}
