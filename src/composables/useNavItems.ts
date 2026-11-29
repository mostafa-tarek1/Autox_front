import type { RouteLocationRaw } from 'vue-router'

export interface NavItem {
  key: 'home' | 'offers' | 'orders' | 'quoteRequest' | 'quotes' | 'vouchers' | 'contact'
  to: RouteLocationRaw
}

/** Main navigation, in the order shown in the navbar (start → end). */
export const navItems: NavItem[] = [
  { key: 'home', to: { name: 'home' } },
  { key: 'offers', to: { name: 'offers' } },
  { key: 'orders', to: '/orders' },
  { key: 'quoteRequest', to: '/quotes/request' },
  { key: 'quotes', to: '/quotes' },
  { key: 'vouchers', to: '/vouchers' },
  { key: 'contact', to: '/contact' },
]
