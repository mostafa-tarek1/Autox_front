import type { RouteLocationRaw } from 'vue-router'

/**
 * One order, as the design shows it: its card in «الطلبات», on its own tab, with its number in the
 * search box. The design has no order page; every «تفاصيل الطلب» leads here.
 */
export function orderLink(reference: string): RouteLocationRaw {
  return { name: 'orders', query: { order: reference } }
}
