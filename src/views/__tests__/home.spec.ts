import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { ApiCart, ApiCartItem } from '@/services/api/cart'
import type {
  CatalogFilters,
  CatalogOffer,
  PartDetail,
  PartInfo,
  PartSearch,
  PartSummary,
} from '@/services/api/catalog'
import HomeView from '@/views/HomeView.vue'

vi.mock('@/stores/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/auth')>()),
  readStoredToken: () => 'test-token',
}))

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

const money = (total: number) => ({
  before_vat: (total / 1.15).toFixed(2),
  vat: (total - total / 1.15).toFixed(2),
  total: total.toFixed(2),
})

function partInfo(id: number): PartInfo {
  return {
    id,
    number: `P-${id}`,
    name: `قطعة ${id}`,
    type: 'original',
    type_label: 'أصلي',
    brand: 'تويوتا',
    brand_logo: null,
    origin: 'اليابان',
  }
}

function summary(id: number): PartSummary {
  return {
    ...partInfo(id),
    lowest_price: money(100),
    offers_count: 2,
    has_stock: true,
    has_discount: false,
  }
}

/** Offer `id` of a part, «المورد position», with the alternatives its supplier marked. */
function offer(id: number, position: number, alternatives: PartSummary[] = []): CatalogOffer {
  return {
    id,
    label: `المورد ${position}`,
    position,
    price: money(100 * position),
    in_stock: true,
    discounted: false,
    alternatives,
  }
}

function cartLine(id: number, offerId: number, partId: number, position: number): ApiCartItem {
  return {
    id,
    offer_id: offerId,
    label: `المورد ${position}`,
    part: partInfo(partId),
    quantity: 1,
    available: true,
    in_stock: true,
    unit_price: money(100 * position),
    line_total: (100 * position).toFixed(2),
  }
}

function cartOf(items: ApiCartItem[]): ApiCart {
  return {
    items,
    items_count: items.length,
    totals: money(100),
    stock: 'all',
    can_buy_now: true,
    can_request: false,
    blockers: [],
  }
}

const filters: CatalogFilters = {
  part_types: [{ value: 'original', label: 'أصلي' }],
  car_brands: [{ id: 4, name: 'تويوتا' }],
  origin_countries: [{ id: 5, name: 'اليابان' }],
}

const page = (parts: PartSummary[], suggestions: PartSummary[] = []): PartSearch => ({
  parts,
  suggestions,
  meta: { current_page: 1, last_page: 1, total: parts.length },
})

interface Catalog {
  /** Answers `GET catalog/parts` from its query. */
  search: (query: URLSearchParams) => PartSearch
  parts?: Record<number, PartDetail>
  cart?: ApiCartItem[]
}

/** The catalog and cart routes the home page calls. */
function useHomeServer(catalog: Catalog) {
  let cart = catalog.cart ?? []
  return useFakeApi((request: RecordedRequest) => {
    if (request.path === 'catalog/filters') {
      return { data: filters }
    }
    if (request.path.startsWith('catalog/parts?') || request.path === 'catalog/parts') {
      return { data: catalog.search(request.url.searchParams) }
    }
    const part = request.path.match(/^catalog\/parts\/(\d+)$/)
    if (part) {
      return { data: catalog.parts?.[Number(part[1])] }
    }
    if (request.method === 'POST' && request.path === 'cart/items') {
      const { offer_id: offerId } = request.body as { offer_id: number }
      cart = [...cart, cartLine(cart.length + 100, offerId, 2, 1)]
    }
    return { data: cartOf(cart) }
  })
}

async function mountHome() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'home', component: Page }],
  })
  await router.replace('/')
  const wrapper = mount(HomeView, {
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function search(wrapper: VueWrapper, value: string) {
  await wrapper.get('form[role="search"] input').setValue(value)
  await wrapper.get('form[role="search"]').trigger('submit')
  await flushPromises()
}

async function pickBrand(wrapper: VueWrapper) {
  const brand = wrapper.findAll('aside button[aria-expanded]').find((b) => b.text() === 'تويوتا')!
  await brand.trigger('click')
  await flushPromises()
}

const searches = (requests: RecordedRequest[]) =>
  requests.filter((request) => /^catalog\/parts(\?|$)/.test(request.path))

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
})

describe('home search', () => {
  it('keeps the sidebar when a filtered search finds nothing, so the filter can be cleared', async () => {
    const { requests } = useHomeServer({
      search: (query) => (query.get('search') ? page([], [summary(9)]) : page([summary(1)])),
      parts: { 1: { part: partInfo(1), offers: [offer(10, 1)] } },
    })
    const wrapper = await mountHome()

    await pickBrand(wrapper)
    await search(wrapper, 'NOPE')

    expect(searches(requests).at(-1)?.url.searchParams.get('car_brand_id')).toBe('4')
    expect(wrapper.text()).not.toContain('المنتج غير متوفر حاليا')
    expect(wrapper.text()).toContain('لا توجد قطع مطابقة')
    expect(wrapper.find('aside').exists()).toBe(true)

    await pickBrand(wrapper)

    expect(searches(requests).at(-1)?.url.searchParams.has('car_brand_id')).toBe(false)
  })

  it('shows «المنتج غير متوفر حاليا» for a search without a filter', async () => {
    useHomeServer({ search: () => page([], [summary(9)]) })
    const wrapper = await mountHome()

    await search(wrapper, 'NOPE')

    expect(wrapper.text()).toContain('المنتج غير متوفر حاليا')
    expect(wrapper.find('aside').exists()).toBe(false)
  })

  it('goes back to browsing when the box is searched empty', async () => {
    const { requests } = useHomeServer({
      search: (query) => (query.get('search') ? page([]) : page([summary(1)])),
      parts: { 1: { part: partInfo(1), offers: [offer(10, 1)] } },
    })
    const wrapper = await mountHome()

    await search(wrapper, 'NOPE')
    expect(wrapper.text()).toContain('المنتج غير متوفر حاليا')

    await search(wrapper, '')

    expect(searches(requests).at(-1)?.url.searchParams.has('search')).toBe(false)
    expect(wrapper.text()).not.toContain('المنتج غير متوفر حاليا')
    expect(wrapper.text()).toContain('قطعة 1')
    expect(localStorage.getItem('autox.recentSearches')).not.toContain('""')
  })

  it('says nothing matches when browsing filters find no part', async () => {
    useHomeServer({
      search: (query) => (query.get('car_brand_id') ? page([]) : page([summary(1)])),
    })
    const wrapper = await mountHome()

    expect(wrapper.text()).not.toContain('لا توجد قطع مطابقة')
    await pickBrand(wrapper)

    expect(wrapper.text()).toContain('0 قطعة')
    expect(wrapper.text()).toContain('لا توجد قطع مطابقة')
  })
})

describe('home cart quantities', () => {
  it("ties an alternative to the offer it adds, never another supplier's line of its part", async () => {
    const { requests } = useHomeServer({
      search: () => page([summary(1)]),
      parts: {
        1: { part: partInfo(1), offers: [offer(10, 1, [summary(2)])] },
        2: { part: partInfo(2), offers: [offer(20, 1), offer(21, 2)] },
      },
      // Part 2 from its second supplier is already in the cart.
      cart: [cartLine(1, 21, 2, 2)],
    })
    const wrapper = await mountHome()
    await wrapper.get('article button[aria-controls]').trigger('click')
    const stepper = () => wrapper.get('[role="group"][aria-label="كمية القطعة P-2"]')

    expect(stepper().get('output').text()).toBe('0')

    await stepper().findAll('button')[1]!.trigger('click')
    await flushPromises()

    const adds = requests.filter((r) => r.method === 'POST' && r.path === 'cart/items')
    expect(adds.map((r) => r.body)).toEqual([{ offer_id: 20, quantity: 1 }])
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
    expect(stepper().get('output').text()).toBe('1')
  })
})
