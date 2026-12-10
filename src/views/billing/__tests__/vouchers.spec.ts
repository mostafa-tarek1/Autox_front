import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import VoucherSuccessModal from '@/components/billing/VoucherSuccessModal.vue'
import { i18n } from '@/plugins/i18n'
import type {
  Installments,
  Voucher,
  VoucherListEntry,
  VoucherQuote,
} from '@/services/api/vouchers'
import CreateVoucherView from '@/views/billing/CreateVoucherView.vue'
import VoucherTransactionsView from '@/views/billing/VoucherTransactionsView.vue'
import VouchersView from '@/views/billing/VouchersView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function mountView(
  component: typeof CreateVoucherView | typeof VoucherTransactionsView | typeof VouchersView,
  path: string,
  handler: (request: RecordedRequest) => FakeReply,
) {
  const server = useFakeApi(handler)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/vouchers', name: 'vouchers', component: Page },
      { path: '/vouchers/create', name: 'voucher-create', component: Page },
      { path: '/vouchers/transactions', name: 'voucher-transactions', component: Page },
      { path: '/terms', name: 'terms', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(component, { global: { plugins: [router, i18n, createPinia()] } })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

function quote(amount: string, withinLimits = true): VoucherQuote {
  const fee = (Number(amount) * 0.04).toFixed(2)
  return {
    provider: 'tabby',
    amount,
    fee_bps: 400,
    fee,
    total: (Number(amount) + Number(fee)).toFixed(2),
    min: '100.00',
    max: '5000.00',
    within_limits: withinLimits,
  }
}

function created(status: Voucher['status']): Voucher {
  return {
    reference: 'V-ABCDEFGH23',
    status,
    status_label: 'بانتظار العميل',
    provider: 'tabby',
    provider_label: 'تابي',
    amount: '1000.00',
    total: '1040.00',
    fee_bps: 400,
    fee: '40.00',
    link_expires_at: '2026-12-09T12:00:00+03:00',
    created_at: '2026-12-08T12:00:00+03:00',
    customer_name: 'عميل تجريبي',
    customer_phone: '+966500000000',
    invoice_number: null,
    note: null,
  }
}

async function fillForm(wrapper: VueWrapper, amount: string) {
  await wrapper.get('input[autocomplete="name"]').setValue('عميل تجريبي')
  await wrapper.get('input[type="tel"]').setValue('500000000')
  await wrapper.get('input[type="number"]').setValue(amount)
  await wrapper.get('input[type="radio"][value="tabby"]').setValue(true)
  // «معادلة الفاتورة», then the terms.
  for (const box of wrapper.findAll('input[type="checkbox"]')) {
    await box.setValue(true)
  }
}

describe('«انشاء قسيمة شراء»', () => {
  it("prices the amount once typing stops, then sends the customer's link", async () => {
    const { wrapper, requests } = await mountView(
      CreateVoucherView,
      '/vouchers/create',
      (request) => {
        if (request.path === 'vouchers/quote') {
          return { data: quote((request.body as { amount: string }).amount) }
        }
        if (request.path === 'vouchers' && request.method === 'POST') {
          return { status: 201, message: 'أُرسل الرابط.', data: created('awaiting_customer') }
        }
        return { status: 404 }
      },
    )
    vi.useFakeTimers()

    await fillForm(wrapper, '100')
    await wrapper.get('input[type="number"]').setValue('1000')
    vi.advanceTimersByTime(300)
    await flushPromises()

    const summary = wrapper.get('dl').text()
    expect(summary).toContain('1,000')
    expect(summary).toContain('40')
    expect(summary).toContain('1,040')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['POST', 'vouchers/quote'],
      ['POST', 'vouchers'],
    ])
    expect(requests[1]?.body).toEqual({
      provider: 'tabby',
      amount: '1000',
      customer_name: 'عميل تجريبي',
      customer_phone: '500000000',
    })
    expect(wrapper.getComponent(VoucherSuccessModal).props('open')).toBe(true)
  })

  it('creates nothing until «معادلة الفاتورة» is ticked (bug 21)', async () => {
    const { wrapper, requests } = await mountView(CreateVoucherView, '/vouchers/create', () => ({
      data: quote('1000'),
    }))
    vi.useFakeTimers()

    await fillForm(wrapper, '1000')
    vi.advanceTimersByTime(300)
    await flushPromises()
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('يجب تأكيد مراجعة معادلة الفاتورة')
    expect(requests.map((request) => request.path)).toEqual(['vouchers/quote'])
  })

  it('says the limits when the total is outside them, and sends nothing', async () => {
    const { wrapper, requests } = await mountView(CreateVoucherView, '/vouchers/create', () => ({
      data: quote('9000', false),
    }))
    vi.useFakeTimers()

    await fillForm(wrapper, '9000')
    vi.advanceTimersByTime(300)
    await flushPromises()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('من 100.00 إلى 5000.00')
    expect(requests.map((request) => request.path)).toEqual(['vouchers/quote'])
  })

  it("puts the server's refusal under the field it is about", async () => {
    const { wrapper } = await mountView(CreateVoucherView, '/vouchers/create', (request) => {
      if (request.path === 'vouchers/quote') {
        return { data: quote('1000') }
      }
      return {
        status: 422,
        message: 'تحقق من البيانات.',
        data: [{ customer_phone: ['رقم الجوال غير صحيح.'] }],
      }
    })
    vi.useFakeTimers()

    await fillForm(wrapper, '1000')
    vi.advanceTimersByTime(300)
    await flushPromises()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('رقم الجوال غير صحيح.')
    expect(wrapper.find('[role="alert"].bg-error\\/10').exists()).toBe(false)
    expect(wrapper.getComponent(VoucherSuccessModal).props('open')).toBe(false)
  })

  it('shows why when the voucher was cancelled before the link went out', async () => {
    const { wrapper } = await mountView(CreateVoucherView, '/vouchers/create', (request) =>
      request.path === 'vouchers/quote'
        ? { data: quote('1000') }
        : { status: 201, message: 'أُلغيت القسيمة قبل إرسال الرابط.', data: created('cancelled') },
    )
    vi.useFakeTimers()

    await fillForm(wrapper, '1000')
    vi.advanceTimersByTime(300)
    await flushPromises()
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('أُلغيت القسيمة قبل إرسال الرابط.')
    expect(wrapper.getComponent(VoucherSuccessModal).props('open')).toBe(false)
  })
})

function listed(reference: string, status: VoucherListEntry['status']): VoucherListEntry {
  return {
    reference,
    status,
    status_label: '',
    provider: 'tamara',
    provider_label: 'تمارا',
    amount: '2000.00',
    total: '2080.00',
    link_expires_at: '2026-12-09T12:00:00+03:00',
    created_at: '2026-12-08T12:00:00+03:00',
  }
}

describe('«قسائم الشراء»', () => {
  const vouchers = [listed('V-PAID000001', 'settled'), listed('V-WAIT000002', 'awaiting_customer')]

  function customerOf(reference: string) {
    return {
      customer_name: `عميل ${reference.slice(-1)}`,
      customer_phone: '+966500000000',
      note: reference.endsWith('1') ? 'فاتورة 77' : null,
    }
  }

  /** `withCustomers`: the list carries the customer (C-287); without it, only the details do. */
  async function mountTransactions(withCustomers = true) {
    return mountView(VoucherTransactionsView, '/vouchers/transactions', (request) => {
      if (request.path.startsWith('vouchers?')) {
        const status = request.url.searchParams.get('status')
        const kept = status ? vouchers.filter((entry) => entry.status === status) : vouchers
        return {
          data: {
            vouchers: kept.map((entry) =>
              withCustomers ? { ...entry, ...customerOf(entry.reference) } : entry,
            ),
            ...(withCustomers ? { summary: { total_sales: '4150.00' } } : {}),
            meta: {
              current_page: Number(request.url.searchParams.get('page')),
              last_page: 2,
              total: kept.length,
            },
          },
        }
      }
      if (request.path.startsWith('vouchers/export')) {
        return { data: [] }
      }
      if (request.path.startsWith('vouchers/')) {
        const reference = request.path.slice('vouchers/'.length)
        const entry = vouchers.find((voucher) => voucher.reference === reference)
        return { data: { ...created('settled'), ...entry, ...customerOf(reference) } }
      }
      if (request.path.startsWith('wallet?')) {
        return { data: { balance: '1250.50', reserved: '0.00', entries: [], meta: {} } }
      }
      return { status: 404 }
    })
  }

  it('lists each voucher with its customer, and the balance and total sales on top', async () => {
    const { wrapper, requests } = await mountTransactions()

    expect(requests.map((request) => request.path).sort()).toEqual([
      'vouchers?page=1',
      'wallet?page=1',
    ])
    const table = wrapper.get('table').text()
    expect(table).toContain('#V-PAID000001')
    expect(table).toContain('عميل 1')
    expect(table).toContain('0500000000')
    expect(table).toContain('فاتورة 77')
    expect(table).toContain('08/12/2026')
    expect(table).toContain('تم الدفع')
    expect(table).toContain('جاري المعالجة')
    const cards = wrapper.get('section[aria-label]').text()
    expect(cards).toContain('1,250.5')
    expect(cards).toContain('4,150')
  })

  it("reads each voucher's details for its customer when the list has none", async () => {
    const { wrapper, requests } = await mountTransactions(false)

    expect(requests.map((request) => request.path).sort()).toEqual([
      'vouchers/V-PAID000001',
      'vouchers/V-WAIT000002',
      'vouchers?page=1',
      'wallet?page=1',
    ])
    expect(wrapper.get('table').text()).toContain('عميل 2')
    expect(wrapper.get('section[aria-label]').text()).toContain('—')
  })

  it('asks the API for the state, the search and the days, from the first page', async () => {
    const { wrapper, requests } = await mountTransactions()
    await wrapper.findAll('nav button').find((button) => button.text() === '2')?.trigger('click')
    await flushPromises()
    requests.splice(0)

    const select = wrapper.findComponent({ name: 'SelectField' })
    select.vm.$emit('update:modelValue', 'settled')
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual(['vouchers?status=settled&page=1'])
    expect(wrapper.get('table').text()).not.toContain('V-WAIT000002')

    vi.useFakeTimers()
    await wrapper.get('input[type="search"]').setValue(' 0500 ')
    await wrapper.get('input[type="search"]').setValue(' 05000 ')
    vi.advanceTimersByTime(300)
    const [from, to] = wrapper.findAll('input[type="date"]')
    await from!.setValue('2026-12-01')
    await to!.setValue('2026-12-08')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe(
      'vouchers?status=settled&search=05000&from=2026-12-01&to=2026-12-08&page=1',
    )
    expect(requests.filter((request) => request.path.includes('search=0500&'))).toEqual([])
  })

  it('pages the cards wherever they show (below xl), not on phones only', async () => {
    const { wrapper } = await mountTransactions()

    const cards = wrapper.get('ul.xl\\:hidden')
    expect(cards.findAll('li')).toHaveLength(2)
    const pagers = wrapper.findAllComponents({ name: 'BasePagination' })
    expect(pagers).toHaveLength(2)
    const [inTable, underCards] = pagers.map((pager) => pager.element.parentElement!)
    expect(inTable!.closest('.xl\\:block')).not.toBeNull()
    expect(underCards!.classList).toContain('xl:hidden')
    expect(underCards!.className).not.toMatch(/\b(sm|md|lg):hidden\b/)
  })

  it('downloads the CSV of the same filters', async () => {
    const { wrapper, requests } = await mountTransactions()
    const createObjectURL = vi.fn<() => string>(() => 'blob:vouchers')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<() => void>() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const select = wrapper.findComponent({ name: 'SelectField' })
    select.vm.$emit('update:modelValue', 'awaiting_customer')
    await flushPromises()
    const download = wrapper
      .findAll('button')
      .find((button) => button.text() === i18n.global.t('billing.downloadExcel'))
    await download!.trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('vouchers/export?status=awaiting_customer')
    expect(click).toHaveBeenCalled()
  })
})

describe('«خدمات التقسيط»', () => {
  function state(status: Installments['status'], extra: Partial<Installments> = {}): Installments {
    return { status, reason: null, decided_at: null, can_request_at: null, ...extra }
  }

  function heroButton(wrapper: VueWrapper) {
    return wrapper.get('#installments-title').element.closest('section')?.querySelector('a, button')
  }

  it('opens «انشاء قسيمة شراء» once the service is enabled', async () => {
    const { wrapper } = await mountView(VouchersView, '/vouchers', () => ({
      data: state('approved'),
    }))

    const button = heroButton(wrapper)
    expect(button?.textContent).toContain('انشاء قسيمة شراء')
    expect(button?.getAttribute('href')).toBe('/vouchers/create')
  })

  it('says why it was refused and from when to ask again', async () => {
    const { wrapper } = await mountView(VouchersView, '/vouchers', () => ({
      data: state('rejected', { reason: 'السجل منتهي', can_request_at: '2099-01-15T09:00:00Z' }),
    }))

    expect(heroButton(wrapper)?.hasAttribute('disabled')).toBe(true)
    const status = wrapper.get('[role="status"]').text()
    expect(status).toContain('السجل منتهي')
    expect(status).toContain('15/01/2099')
  })

  it("asks for the service and shows the server's answer", async () => {
    const { wrapper, requests } = await mountView(VouchersView, '/vouchers', (request) =>
      request.method === 'POST'
        ? { status: 201, message: 'وصل طلبك وسنراجعه قريبًا.', data: state('pending') }
        : { data: state('none') },
    )

    ;(heroButton(wrapper) as HTMLElement).click()
    await flushPromises()

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['GET', 'installments'],
      ['POST', 'installments/requests'],
    ])
    expect(wrapper.get('[role="status"]').text()).toBe('وصل طلبك وسنراجعه قريبًا.')
  })
})
