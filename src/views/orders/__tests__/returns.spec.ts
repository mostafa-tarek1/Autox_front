import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { orderItem } from '@/__tests__/support/payments'
import { i18n } from '@/plugins/i18n'
import type { ApiReturnListEntry, OrderShipments } from '@/services/api/orders'
import ReturnRequestView from '@/views/orders/ReturnRequestView.vue'
import ReturnsView from '@/views/orders/ReturnsView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
const { createObjectURL, revokeObjectURL } = URL

/** An IntersectionObserver whose targets come on screen when the test says so. */
class FakeObserver {
  static all: FakeObserver[] = []
  readonly targets = new Set<Element>()

  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeObserver.all.push(this)
  }

  observe(target: Element): void {
    this.targets.add(target)
  }

  unobserve(target: Element): void {
    this.targets.delete(target)
  }

  disconnect(): void {
    this.targets.clear()
  }

  static showAll(): void {
    for (const observer of FakeObserver.all) {
      const entries = [...observer.targets].map(
        (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry,
      )
      if (entries.length) {
        observer.callback(entries, observer as unknown as IntersectionObserver)
      }
    }
  }
}

beforeEach(() => {
  FakeObserver.all = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  // A released photo is revoked a minute later: those timers never outlive a test.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let created = 0
  Object.assign(URL, {
    createObjectURL: vi.fn<() => string>(() => `blob:photo-${++created}`),
    revokeObjectURL: vi.fn<() => void>(),
  })
})

afterEach(async () => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  await flushPromises()
  i18n.global.locale.value = 'ar'
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
  Object.assign(URL, { createObjectURL, revokeObjectURL })
})

function returnEntry(
  reference: string,
  overrides: Partial<ApiReturnListEntry> = {},
): ApiReturnListEntry {
  return {
    order_reference: '7KQ2M9XH4P',
    reference,
    order_item_id: 22,
    label: 'المورد 1',
    part: { id: 12, number: '81110-06A40', name: 'فانوس كامري' },
    type: { value: 'return', label: 'إرجاع' },
    reason: { value: 'broken', label: 'مكسورة' },
    note: 'الغطاء مكسور',
    quantity: 1,
    status: { value: 'open', label: 'مفتوح' },
    decision_reason: null,
    refunded: null,
    created_at: '2026-11-20T06:31:00.000000Z',
    decided_at: null,
    photos: [1, 2, 3].map((id) => ({
      id,
      name: `photo-${id}.jpg`,
      mime: 'image/jpeg',
      url: `http://test.local/partsx-dashboard/web/v1/returns/${reference}/photos/${id}`,
    })),
    ...overrides,
  }
}

async function mountPage(
  component: Component,
  path: string,
  handler: (request: RecordedRequest) => FakeReply | Promise<FakeReply>,
  props: Record<string, unknown> = {},
) {
  const server = useFakeApi(handler)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/orders', name: 'orders', component: Page },
      { path: '/returns', name: 'returns', component: Page },
      { path: '/orders/:id/return', name: 'order-return', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(component, {
    props,
    global: { plugins: [router, i18n, createPinia()] },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

function photoRequests(requests: RecordedRequest[]): string[] {
  return requests.map((request) => request.path).filter((path) => path.includes('/photos/'))
}

describe('the returns list', () => {
  /** Photo downloads the fake API holds until answered. */
  let held: Array<() => void>

  function server(returns: ApiReturnListEntry[], photo: FakeReply = { data: {} }) {
    held = []
    return (request: RecordedRequest): FakeReply | Promise<FakeReply> => {
      if (request.path.includes('/photos/')) {
        return new Promise((resolve) => held.push(() => resolve(photo)))
      }
      return { data: { returns, meta: { current_page: 1, last_page: 1, total: returns.length } } }
    }
  }

  async function answerAll(): Promise<void> {
    while (held.length) {
      held.splice(0).forEach((answer) => answer())
      await flushPromises()
    }
  }

  it('downloads the photos near the screen, three at a time, and once in any language', async () => {
    const pdf = { id: 4, name: 'invoice.pdf', mime: 'application/pdf', url: 'returns/X/photos/4' }
    const first = returnEntry('HQZMFQ7SVG')
    const { wrapper, requests } = await mountPage(
      ReturnsView,
      '/returns',
      server([{ ...first, photos: [...first.photos, pdf] }, returnEntry('HQZMFQ7SVH')]),
    )

    // Nothing is downloaded before the tiles come near: grey tiles, no file names.
    expect(photoRequests(requests)).toEqual([])
    expect(wrapper.findAll('[aria-busy="true"]')).toHaveLength(6)
    expect(wrapper.text()).not.toContain('photo-1.jpg')
    expect(wrapper.text()).toContain('invoice.pdf')

    FakeObserver.showAll()
    await flushPromises()
    expect(photoRequests(requests)).toHaveLength(3)

    await answerAll()
    expect(photoRequests(requests)).toHaveLength(6)
    expect(wrapper.findAll('img')).toHaveLength(6)

    // Another language reads the list again; its photos come from the copies already here.
    i18n.global.locale.value = 'en'
    await flushPromises()
    expect(requests.filter((request) => request.path.startsWith('returns?'))).toHaveLength(2)
    FakeObserver.showAll()
    await flushPromises()
    expect(photoRequests(requests)).toHaveLength(6)
    expect(wrapper.findAll('img')).toHaveLength(6)
  })

  it('says a photo failed instead of showing its file name', async () => {
    const { wrapper } = await mountPage(
      ReturnsView,
      '/returns',
      server([returnEntry('FAILEDPH0T')], {
        status: 429,
        message: 'لقد أرسلت عدداً كبيراً من الطلبات',
      }),
    )

    FakeObserver.showAll()
    await flushPromises()
    await answerAll()

    expect(wrapper.text()).toContain('تعذّر تحميل الصورة')
    expect(wrapper.text()).not.toContain('photo-1.jpg')
  })

  it("names the reason in the form's words, and shows «—» for an empty note", async () => {
    const { wrapper } = await mountPage(
      ReturnsView,
      '/returns',
      server([
        returnEntry('HQZMFQ7SVG', { note: null, photos: [] }),
        returnEntry('HQZMFQ7SVH', {
          reason: { value: 'late' as never, label: 'متأخرة' },
          photos: [],
        }),
      ]),
    )

    const [known, unknown] = wrapper.findAll('article').map((card) => card.findAll('dd'))
    expect(known!.map((field) => field.text())).toEqual(['يوجد بعض المنتجات تالفه', '—'])
    expect(unknown!.map((field) => field.text())).toEqual(['متأخرة', 'الغطاء مكسور'])
  })
})

describe('the return form', () => {
  it('lists the file types the API takes in the drop area', async () => {
    const shipments: OrderShipments = {
      order_reference: '7KQ2M9XH4P',
      return_policy: null,
      photo_limits: { count: 3, kb: 5120, types: ['jpg', 'png', 'pdf'] },
      items: [
        {
          order_item_id: 22,
          label: 'المورد 1',
          part: { id: 12, number: '81110-06A40', name: 'فانوس كامري' },
          quantity: 1,
          refundable_quantity: 1,
          stage: { value: 'received', label: 'مستلم' },
          paid_at: '2026-11-17T06:30:00.000000Z',
          receipt_due_at: '2026-11-20T06:30:00.000000Z',
          received_at: '2026-11-20T06:30:00.000000Z',
          return_due_at: '2026-11-27T06:30:00.000000Z',
          settled_at: null,
          can_request_return: true,
          return_requests: [],
        },
      ],
    }
    const order = {
      reference: '7KQ2M9XH4P',
      status: 'open',
      status_label: 'مفتوح',
      requested_at: '2026-11-16T09:00:00.000000Z',
      closed_at: null,
      items: [{ ...orderItem(22, 115, 1), status: 'paid', status_label: 'مدفوع' }],
    }
    const { wrapper } = await mountPage(
      ReturnRequestView,
      '/orders/7KQ2M9XH4P/return',
      (request) => ({ data: request.path.endsWith('/shipments') ? shipments : order }),
      { id: '7KQ2M9XH4P' },
    )

    expect(wrapper.text()).toContain('JPG أو PNG أو PDF · 0 من 3')
    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.jpg,.png,.pdf')
  })
})
