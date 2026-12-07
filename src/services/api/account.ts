import type { TraderAddress } from '@/services/api/auth'
import { api } from '@/services/api/client'

/** The trader's delivery addresses (spec 022) and the cities they can be in. */

export interface City {
  id: number
  name: string
}

/** Public: the active delivery cities. */
export function fetchCities(): Promise<City[]> {
  return api<City[]>('cities')
}

/** The first address becomes the default. Returns the whole list. */
export function addAddress(body: {
  delivery_city_id: number
  address: string
}): Promise<{ addresses: TraderAddress[] }> {
  return api<{ addresses: TraderAddress[] }>('traders/me/addresses', { method: 'POST', body })
}
