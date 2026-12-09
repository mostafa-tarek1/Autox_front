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
const FAILED_HINT = 'تعذر إصدار الفاتورة من النظام المحاسبي، وفريق AutoX يتابعها'

function invoice(reference: string, overrides: Partial<SupplierInvoice> = {}): SupplierInvoice {
  return {
    reference,
    number: 'FAKE-000004',
    status: { value: 'issued', label: 'صادر' },
    issued_at: '2026-11-28T12:33:17.000000Z',
    order_number: 'XKC9B2JR3E',
    customer: 'مؤسسة قطع الشرق',
    subtotal: '1172.83',
    vat: '175.93',
    total: '1348.76',
    vat_exempt: false,
    document_url: PROVIDER_URL,
    document_source: 'provider',
    // Riyadh: 26/11/2026 (the issue day is the 28th).
    created_at: '2026-11-25T22:15:00.000000Z',
    ...overrides,
  }
}

const invoices = [
  invoice('V3T95FDMMB'),
  invoice('4HYN77YV46', {
    order_number: '7KQ2M9XH4P',
    customer: 'ورشة النخبة',
    document_url: FILE_URL,
    document_source: 'file',
  }),
  invoice('REMP9NU6AM', {
    number: null,
    status: { value: 'issuing', label: 'قيد الإصدار' },
    issued_at: null,
    customer: null,
    document_url: null,
    document_source: null,
    created_at: '2026-12-03T12:00:00.000000Z',
  }),
  invoice('F41LED0001', {
    number: null,
    order_number: 'M3QX8D2KZT',
    status: { value: 'failed', label: 'تعذر الإصدار' },
    issued_at: null,
    document_url: null,
    document_source: null,
    created_at: '2026-12-04T08:00:00.000000Z',
  }),
]

function serve(handler: (request: RecordedRequest) => FakeReply | undefined = () => undefined) {
  return useFakeApi(
    (request) => {
      const reply = handler(request)
      if (reply) {
        return reply
      }
      if (request.path.startsWith('supplier/invoices?')) {
        return { data: { invoices, meta: { current_page: 1, last_page: 2, total: 23 } } }
      }
      const one = /^supplier\/invoices\/([^/?]+)$/.exec(request.path)
      if (one) {
        const found = invoices.find((candidate) => candidate.reference === one[1])
        return found ? { data: found } : { status: 404, message: 'المستند غير موجود' }
      }
      return { data: 'PDF' }
    },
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

async function sortBy(wrapper: VueWrapper, label: string): Promise<void> {
  await wrapper.find('button[aria-haspopup="menu"]').trigger('click')
  await wrapper
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === label)!
    .trigger('click')
  await flushPromises()
}

describe('supplier invoices', () => {
  it("lists the invoices with the order, the total, the trader's organization and the day made", async () => {
    const { wrapper, requests } = await mountList()

    expect(requests[0]?.path).toBe('supplier/invoices?page=1')
    const rows = wrapper
      .findAll('tbody tr')
      .map((row) => row.findAll('td').map((cell) => cell.text()))
    expect(rows.map((cells) => cells[0])).toEqual([
      'XKC9B2JR3E',
      '7KQ2M9XH4P',
      'XKC9B2JR3E',
      'M3QX8D2KZT',
    ])
    expect(rows[0]?.[1]).toContain('1348.76')
    expect(rows.map((cells) => cells[2])).toEqual([
      'مؤسسة قطع الشرق',
      'ورشة النخبة',
      '',
      'مؤسسة قطع الشرق',
    ])
    expect(rows.map((cells) => cells[3])).toEqual([
      '26/11/2026',
      '26/11/2026',
      '03/12/2026',
      '04/12/2026',
    ])
    expect(downloads(wrapper).map((button) => button.attributes('disabled'))).toEqual([
      undefined,
      undefined,
      '',
      '',
    ])
  })

  it('says why an invoice the accounting system refused cannot be downloaded', async () => {
    const { wrapper } = await mountList()

    const [, , issuing, failed] = downloads(wrapper)
    expect(issuing!.attributes('title')).toBe(
      'تظهر الفاتورة للتحميل بعد إصدارها من النظام المحاسبي',
    )
    expect(failed!.attributes('title')).toBe(FAILED_HINT)
  })

  it('asks the API for the chosen order, from the first page', async () => {
    const { wrapper, requests } = await mountList()
    await wrapper
      .findAll('nav button')
      .find((button) => button.text() === '2')!
      .trigger('click')
    await flushPromises()
    expect(requests.at(-1)?.path).toBe('supplier/invoices?page=2')

    await sortBy(wrapper, 'الأقدم')
    expect(requests.at(-1)?.path).toBe('supplier/invoices?page=1&sort=oldest')

    await sortBy(wrapper, 'المبلغ: الأعلى')
    expect(requests.at(-1)?.path).toBe('supplier/invoices?page=1&sort=highest')

    await sortBy(wrapper, 'المبلغ: الأقل')
    expect(requests.at(-1)?.path).toBe('supplier/invoices?page=1&sort=lowest')

    await sortBy(wrapper, 'الأحدث')
    expect(requests.at(-1)?.path).toBe('supplier/invoices?page=1&sort=newest')
    // The rows stay in the order the API sent them.
    expect(wrapper.findAll('tbody tr').at(-1)?.find('td').text()).toBe('M3QX8D2KZT')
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

  it('opens the invoice page by its reference', async () => {
    const { wrapper, router: routes } = await mountList()

    await wrapper
      .findAll('tbody button')
      .find((button) => button.text() === 'عرض')!
      .trigger('click')
    await flushPromises()

    expect(routes.currentRoute.value.fullPath).toBe('/dashboard/invoices/V3T95FDMMB')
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

  it('reads the invoice from its own endpoint, so a direct link opens it', async () => {
    const { wrapper, requests } = await mountInvoice('/dashboard/invoices/V3T95FDMMB')

    expect(requests.map((request) => request.path)).toEqual(['supplier/invoices/V3T95FDMMB'])
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer supplier-token')
    const details = wrapper.find('dl').text()
    expect(details).toContain('XKC9B2JR3E')
    expect(details).toContain('1348.76')
    expect(details).toContain('صادرة')
    expect(details).toContain('26/11/2026')
    expect(wrapper.find('a[target="_blank"]').attributes('href')).toBe(PROVIDER_URL)
  })

  it('shows an invoice the accounting system refused as failed', async () => {
    const { wrapper } = await mountInvoice('/dashboard/invoices/F41LED0001')

    const chip = wrapper.findAll('dd span').find((span) => span.text() === 'تعذر الإصدار')
    expect(chip?.classes()).toContain('text-error')
    expect(wrapper.text()).toContain(FAILED_HINT)
    const download = wrapper.findAll('button').find((button) => button.text() === 'تحميل الفاتورة')
    expect(download?.attributes('disabled')).toBeDefined()
  })

  it("says when the invoice is not there (another supplier's, a trader's or a missing one)", async () => {
    const { wrapper, requests } = await mountInvoice('/dashboard/invoices/ZZZZZZZZZZ')

    expect(requests.map((request) => request.path)).toEqual(['supplier/invoices/ZZZZZZZZZZ'])
    expect(wrapper.text()).toContain('الفاتورة غير موجودة')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('says why the invoice could not be read', async () => {
    const { wrapper } = await mountInvoice('/dashboard/invoices/V3T95FDMMB', () => ({
      status: 500,
      message: 'حدث خطأ في الخادم',
    }))

    expect(wrapper.find('[role="alert"]').text()).toContain('حدث خطأ في الخادم')
  })
})
