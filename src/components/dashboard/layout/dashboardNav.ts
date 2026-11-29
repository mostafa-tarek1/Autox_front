import type { Component } from 'vue'

import CarSolidIcon from '@/assets/icons/car-01--solid-rounded.svg'
import CarIcon from '@/assets/icons/car-01--stroke-rounded.svg'
import CouponSolidIcon from '@/assets/icons/coupon-01--solid-rounded.svg'
import CouponIcon from '@/assets/icons/coupon-01--stroke-rounded.svg'
import InvoiceSolidIcon from '@/assets/icons/invoice-01--solid-rounded.svg'
import InvoiceIcon from '@/assets/icons/invoice-01--stroke-rounded.svg'
import MoneySolidIcon from '@/assets/icons/money-01--solid-rounded.svg'
import MoneyIcon from '@/assets/icons/money-01--stroke-rounded.svg'
import TermsSolidIcon from '@/assets/icons/security-check--solid-rounded.svg'
import TermsIcon from '@/assets/icons/security-check--stroke-rounded.svg'
import CartSolidIcon from '@/assets/icons/shopping-cart-01--solid-rounded.svg'
import CartIcon from '@/assets/icons/shopping-cart-01--stroke-rounded.svg'

/** `home` is the orders list, labelled "الطلبات" since the Nov 2026 design update. */
export type DashboardSection = 'home' | 'products' | 'quotes' | 'balance' | 'invoices' | 'terms'

export interface DashboardNavItem {
  key: DashboardSection
  routeName: string
  icon: Component
  /** Filled variant shown on the active link, as in the Figma "link" component. */
  activeIcon: Component
}

/** Sidebar links, in the order shown (start → end / top → bottom). */
export const dashboardNav: DashboardNavItem[] = [
  { key: 'home', routeName: 'dashboard', icon: CartIcon, activeIcon: CartSolidIcon },
  { key: 'products', routeName: 'dashboard-products', icon: CarIcon, activeIcon: CarSolidIcon },
  { key: 'quotes', routeName: 'dashboard-quotes', icon: CouponIcon, activeIcon: CouponSolidIcon },
  { key: 'balance', routeName: 'dashboard-balance', icon: MoneyIcon, activeIcon: MoneySolidIcon },
  {
    key: 'invoices',
    routeName: 'dashboard-invoices',
    icon: InvoiceIcon,
    activeIcon: InvoiceSolidIcon,
  },
  { key: 'terms', routeName: 'dashboard-terms', icon: TermsIcon, activeIcon: TermsSolidIcon },
]
