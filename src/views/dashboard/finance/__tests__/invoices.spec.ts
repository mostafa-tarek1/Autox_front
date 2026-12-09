import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { SupplierInvoice } from '@/services/api/supplier/invoices'
import InvoicesView from '@/views/dashboard/finance/InvoicesView.vue'
import InvoiceView from '@/views/dashboard/finance/InvoiceView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

const PROVIDER_URL = 'https://accounting.example/invoices/V3T95FDMMB'
const FILE_URL = 'http://test.local/partsx-dashboard/web/v1/supplier/invoices/4HYN77YV46/document'

function invoice(reference: string, overrides: Partial<SupplierInvoice> = {}): SupplierInvoice {
  return {
    reference,
    number: 'FAKE-000004',
    status: { value: 'issued', label: 'صادر' },
    issued_at: '2026-11-28T12:33:17.000000Z',
    order_number: 'XKC9B2JR3E',
    subtotal: '1172.83',
    vat: '175.93',
    total: '1348.76',
    vat_exempt: false,
    document_url: PROVIDER_URL,
    document_source: 'provider',
    ...overrides,
  }
}

const invoices = [
  invoice('V3T95FDMMB'),
  invoice('4HYN77YV46', {
    order_number: '7KQ2M9XH4P',
    document_url: FILE_URL,
    document_source: 'file',
  }),
  invoice('REMP9NU6AM', {
    number: null,
    status: { value: 'issuing', label: 'قيد الإصدار' },
    issued_at: null,
    document_url: null,
    document_source: null,
  }),
]

function serve(handler: (request: RecordedRequest) => FakeReply | undefined = () => undefined) {
  return useFakeApi(
    (request) =>
      handler(request) ??
      (request.path.startsWith('supplier/invoices?')
        ? { data: { invoices, meta: { current_page: 1, last_page: 2, total: 23 } } }
        : { data: 'PDF' }),
    { supplier: { getToken: () => 'supplier-token' } },
  )
}

function router() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/invoices', name: 'dashboard-invoices', component: InvoicesView },
      { path: '/dashboard/invoices/:id', name: 'dashboard-invoice', component: Page, props: true },
    ],
  })
}

async function mountList() {
  const server = serve()
  const routes = router()
  await routes.replace('/dashboard/invoices')
  const wrapper = mount(InvoicesView, { global: { plugins: [routes, i18n] } })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router: routes, ...server }
}

/** A tab the page opens: where it was sent. */
function fakeTab() {
  const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn<() => void>() }
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  return tab
}

const downloads = (wrapper: VueWrapper) =>
  wrapper.findAll('tbody button').filter((button) => button.text() === 'تحميل')

describe('supplier invoices', () => {
  it('lists the invoices with the order, the total and the issue day; never a customer', async () => {
    const { wrapper, requests } = await mountList()

    expect(requests[0]?.path).toBe('supplier/invoices?page=1')
    const rows = wrapper
      .findAll('tbody tr')
      .map((row) => row.findAll('td').map((cell) => cell.text()))
    expect(rows.map((cells) => cells[0])).toEqual(['XKC9B2JR3E', '7KQ2M9XH4P', 'XKC9B2JR3E'])
    expect(rows[0]?.[1]).toContain('1348.76')
    expect(rows.map((cells) => cells[2])).toEqual(['', '', ''])
    expect(rows.map((cells) => cells[3])).toEqual(['28/11/2026', '28/11/2026', ''])
    expect(downloads(wrapper).map((button) => button.attributes('disabled'))).toEqual([
      undefined,
      undefined,
      '',
    ])
  })

  it("opens the accounting system's page as it is, without the token", async () => {
    const { wrapper, requests } = await mountList()
    const tab = fakeTab()

    await downloads(wrapper)[0]!.trigger('click')
    await flushPromises()

    expect(tab.location.href).toBe(PROVIDER_URL)
    expect(tab.opener).toBeNull()
    expect(requests).toHaveLength(1)
  })

  it('reads an attached PDF with the supplier token', async () => {
    const { wrapper, requests } = await mountList()
    const tab = fakeTab()
    Object.assign(URL, {
      createObjectURL: vi.fn<() => string>(() => 'blob:invoice'),
      revokeObjectURL: vi.fn<() => void>(),
    })

    await downloads(wrapper)[1]!.trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('supplier/invoices/4HYN77YV46/document')
    expect(requests.at(-1)?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(tab.location.href).toBe('blob:invoice')
  })

  it('opens an invoice with the page it is on', async () => {
    const { wrapper, router: routes } = await mountList()

    const next = wrapper.findAll('nav button').find((button) => button.text() === '2')
    await next!.trigger('click')
    await flushPromises()
    await wrapper
      .findAll('tbody button')
      .find((button) => button.text() === 'عرض')!
      .trigger('click')
    await flushPromises()

    expect(routes.currentRoute.value.fullPath).toBe('/dashboard/invoices/V3T95FDMMB?page=2')
  })
})

describe('supplier invoice page', () => {
  async function mountInvoice(
    path: string,
    handler?: (request: RecordedRequest) => FakeReply | undefined,
  ) {
    const server = serve(handler)
    const routes = router()
    await routes.replace(path)
    const id = routes.currentRoute.value.params.id as string
    const wrapper = mount(InvoiceView, { props: { id }, global: { plugins: [routes, i18n] } })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, ...server }
  }

  it('reads the invoice from the page of the list it was opened from', async () => {
    const { wrapper, requests } = await mountInvoice('/dashboard/invoices/V3T95FDMMB?page=2')

    expect(requests.map((request) => request.path)).toEqual(['supplier/invoices?page=2'])
    expect(wrapper.find('dl').text()).toContain('XKC9B2JR3E')
    expect(wrapper.find('dl').text()).toContain('صادرة')
    expect(wrapper.find('a[target="_blank"]').attributes('href')).toBe(PROVIDER_URL)
  })

  it('says when the invoice is not among the latest ones', async () => {
    const { wrapper, requests } = await mountInvoice('/dashboard/invoices/ZZZZZZZZZZ', (request) =>
      request.path.startsWith('supplier/invoices?')
        ? { data: { invoices: [], meta: { current_page: 1, last_page: 1, total: 0 } } }
        : undefined,
    )

    expect(requests.map((request) => request.path)).toEqual(['supplier/invoices?page=1'])
    expect(wrapper.text()).toContain('الفاتورة غير موجودة')
  })
})
