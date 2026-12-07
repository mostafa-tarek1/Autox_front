/** Shapes shared by several API contracts. */

/** SAR as 2-decimal strings: `before_vat` + `vat` = `total`. */
export interface Money {
  before_vat: string
  vat: string
  total: string
}

/** `data.meta` of every list (20 per page unless the contract says otherwise). */
export interface PageMeta {
  current_page: number
  last_page: number
  total: number
}

/** A money string from the API as a number for display (`"1150.00"` → 1150). */
export function amount(value: string | null | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * The N of «المورد N» (`label`): the API sends the label already translated and its `position`
 * only on catalog offers, so cart and order lines read it from the label.
 */
export function supplierNumber(label: string | null | undefined): number {
  const match = label?.match(/\d+/)
  return match ? Number(match[0]) : 0
}

/** Runs `task` over `items`, `limit` at a time, keeping the order of `items`. */
export async function mapWithLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = Array.from<R>({ length: items.length })
  let next = 0
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
