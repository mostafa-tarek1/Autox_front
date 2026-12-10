import type { RouteRecordRaw } from 'vue-router'

import { DashboardLayout } from '@/router/layouts'

/** Full-width product pages (catalog, add, Excel review): no sidebar in the design, site-style top bar. */
const ProductsFocusLayout = () => import('@/components/dashboard/products/ProductsFocusLayout.vue')

/**
 * Supplier dashboard (Figma page "Dashboard"). Every page needs the supplier's session
 * (`signedIn: 'supplier'`, on a layout record for all its children), but the suspended screen (a
 * suspended supplier has no session) and the WhatsApp links' PIN screen.
 */
const routes: RouteRecordRaw[] = [
  {
    path: '/dashboard',
    component: DashboardLayout,
    meta: { signedIn: 'supplier' },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/dashboard/DashboardHomeView.vue'),
        meta: { title: 'dashboardHome', dashboardSection: 'home' },
      },
      {
        path: 'welcome',
        name: 'dashboard-welcome',
        component: () => import('@/views/dashboard/DashboardWelcomeView.vue'),
        meta: { title: 'dashboardHome', dashboardSection: 'home' },
      },
      {
        path: 'products',
        name: 'dashboard-products',
        component: () => import('@/views/dashboard/products/ProductsView.vue'),
        meta: { title: 'dashboardProducts', dashboardSection: 'products' },
      },
      {
        path: 'quotes',
        name: 'dashboard-quotes',
        component: () => import('@/views/dashboard/quotes/QuotesView.vue'),
        meta: { title: 'dashboardQuotes', dashboardSection: 'quotes' },
      },
      {
        path: 'balance',
        name: 'dashboard-balance',
        component: () => import('@/views/dashboard/finance/BalanceView.vue'),
        meta: { title: 'dashboardBalance', dashboardSection: 'balance' },
      },
      {
        path: 'invoices',
        name: 'dashboard-invoices',
        component: () => import('@/views/dashboard/finance/InvoicesView.vue'),
        meta: { title: 'dashboardInvoices', dashboardSection: 'invoices' },
      },
      {
        path: 'profile',
        name: 'dashboard-profile',
        component: () => import('@/views/dashboard/finance/ProfileView.vue'),
        meta: { title: 'dashboardProfile' },
      },
      {
        path: 'terms',
        name: 'dashboard-terms',
        component: () => import('@/views/dashboard/DashboardTermsView.vue'),
        meta: { title: 'dashboardTerms', dashboardSection: 'terms' },
      },
    ],
  },
  /** Suspended supplier account (Figma 1292:12640): standalone, logo-only header. */
  {
    path: '/dashboard/suspended',
    name: 'dashboard-suspended',
    component: () => import('@/views/dashboard/DashboardSuspendedView.vue'),
    meta: { title: 'dashboardSuspended' },
  },
  /** One invoice (Figma 1319:14277): standalone, back button + logo header. */
  {
    path: '/dashboard/invoices/:id',
    name: 'dashboard-invoice',
    component: () => import('@/views/dashboard/finance/InvoiceView.vue'),
    props: true,
    meta: { title: 'dashboardInvoice', signedIn: 'supplier' },
  },
  /** PIN before the dashboard opens (Figma 1195:16117): standalone, logo-only header. */
  {
    path: '/dashboard/pin',
    name: 'dashboard-pin',
    component: () => import('@/views/dashboard/DashboardPinView.vue'),
    meta: { title: 'dashboardPin' },
  },
  /**
   * The supplier's WhatsApp links (`{SUPPLIER_PORTAL_URL}/availability/{token}`, `/rfq/{token}`;
   * specs 008 §3, 014 §3): the PIN card, then that one request. No dashboard session: open.
   */
  {
    path: '/availability/:token',
    name: 'supplier-availability-link',
    component: () => import('@/views/dashboard/AvailabilityLinkView.vue'),
    meta: { title: 'supplierAvailability' },
  },
  {
    path: '/rfq/:token',
    name: 'supplier-rfq-link',
    component: () => import('@/views/dashboard/quotes/QuoteOfferView.vue'),
    props: (route) => ({ linkToken: String(route.params.token) }),
    meta: { title: 'dashboardQuoteOffer' },
  },
  /**
   * The SMS of a paid shipment or a suspension (`{SUPPLIER_PORTAL_URL}/shipments/{id}`): no PIN,
   * the dashboard's own sign-in, then the orders page on that shipment's drawer.
   */
  {
    path: '/shipments/:id',
    redirect: (to) => ({ name: 'dashboard', query: { shipment: String(to.params.id) } }),
  },
  /** Pricing page for a quotation request: standalone (logo-only header), outside the dashboard shell. */
  {
    path: '/dashboard/products/catalog',
    component: ProductsFocusLayout,
    meta: { signedIn: 'supplier' },
    children: [
      {
        path: '',
        name: 'dashboard-catalog',
        component: () => import('@/views/dashboard/products/CatalogView.vue'),
        // With `?alternativeFor=` the page sets its own tab title (`useModeTitle`).
        meta: { title: 'dashboardCatalog', dashboardSection: 'products' },
      },
    ],
  },
  {
    path: '/dashboard/products/new',
    component: ProductsFocusLayout,
    meta: { signedIn: 'supplier' },
    children: [
      {
        path: '',
        name: 'dashboard-product-new',
        component: () => import('@/views/dashboard/products/ProductNewView.vue'),
        // Editing (`?id=`) and a new alternative (`?alternativeFor=`) have their own tab titles,
        // set by the page (`useModeTitle`).
        meta: { title: 'dashboardProductNew', dashboardSection: 'products' },
      },
    ],
  },
  {
    path: '/dashboard/products/excel-review',
    component: ProductsFocusLayout,
    meta: { signedIn: 'supplier' },
    children: [
      {
        path: '',
        name: 'dashboard-excel-review',
        component: () => import('@/views/dashboard/products/ExcelReviewView.vue'),
        meta: { title: 'dashboardExcelReview', dashboardSection: 'products' },
      },
    ],
  },
  {
    path: '/dashboard/quotes/:id/offer',
    name: 'dashboard-quote-offer',
    component: () => import('@/views/dashboard/quotes/QuoteOfferView.vue'),
    meta: { title: 'dashboardQuoteOffer', dashboardSection: 'quotes', signedIn: 'supplier' },
  },
]

export default routes
