import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, type Component } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { checkoutOf, optionsOf, orderItem, paymentOf } from '@/__tests__/support/payments'
import { i18n } from '@/plugins/i18n'
import BankTransferView from '@/views/shop/BankTransferView.vue'
import PaymentResultView from '@/views/shop/PaymentResultView.vue'
import PaymentView from '@/views/shop/PaymentView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

function routerFor(path: string): Router {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/orders', name: 'orders', component: Page },
      { path: '/checkout/payment', name: 'checkout-payment', component: Page },
      { path: '/checkout/payment/bank-transfer', name: 'checkout-bank-transfer', component: Page },
      { path: '/payments/:reference', name: 'payment-result', component: Page },
      { path: '/orders/:id', name: 'order-details', component: Page },
    ],
  })
  void router.replace(path)
  return router
}

async function mountView(view: Component, path: string) {
  const router = routerFor(path)
  await router.isReady()
  const wrapper = mount(view, {
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

const items = [orderItem(21, 289, 1)]

/** Order 7KQ2M9XH4P with one payable item; `pay` answers `POST …/payments`. */
function useOrderServer(pay: (request: RecordedRequest) => FakeReply, options = optionsOf(items)) {
  return useFakeApi((request) => {
    if (request.path === 'orders/7KQ2M9XH4P/checkout') {
      return { data: checkoutOf(items) }
    }
    if (request.path.startsWith('orders/7KQ2M9XH4P/payment-options')) {
      return { data: options }
    }
    if (request.method === 'POST' && request.path === 'orders/7KQ2M9XH4P/payments') {
      return pay(request)
    }
    return { status: 404, message: 'غير موجود' }
  })
}

function dialog(): HTMLElement {
  return document.body.querySelector<HTMLElement>('[role="dialog"]')!
}

function dialogButton(label: string): HTMLButtonElement {
  const buttons = [...dialog().querySelectorAll<HTMLButtonElement>('button')]
  return buttons.find((button) => button.textContent?.includes(label))!
}

async function pick(wrapper: VueWrapper, method: string) {
  await wrapper.get(`input[value="${method}"]`).setValue(true)
  await flushPromises()
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
})

describe('payment page', () => {
  it('lists the methods from the server, with an unavailable one disabled and its reason', async () => {
    useOrderServer(
      () => ({}),
      optionsOf(items, {
        wallet: {
          available: false,
          reason: 'insufficient_balance',
          reason_message: 'رصيد المحفظة لا يكفي.',
        },
        card: { fee: '7.23', fee_vat: '1.08', total: '297.31' },
      }),
    )
    const { wrapper } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    const wallet = wrapper.get('input[value="wallet"]')
    expect(wallet.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('رصيد المحفظة لا يكفي.')
    expect(wrapper.text()).toContain('8.31')
    expect(wrapper.find('input[type="tel"]').exists()).toBe(false)
  })

  it("notes the card fee at the rate the server gives", async () => {
    useOrderServer(
      () => ({}),
      optionsOf(items, { card: { fee_percent: '2.5', fee: '10.00', fee_vat: '1.50' } }),
    )
    const { wrapper } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    expect(wrapper.text()).toContain('يتم تطبيق رسوم 2.5% عند الدفع ب Visa , Mastercard')
  })

  it('sends an electronic payment to the provider once, however often the button is clicked', async () => {
    const assign = vi.fn<(url: string) => void>()
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign })
    let resolvePay!: (reply: FakeReply) => void
    const { requests } = useOrderServer(
      () => new Promise<FakeReply>((resolve) => (resolvePay = resolve)) as unknown as FakeReply,
    )
    const { wrapper } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    await pick(wrapper, 'mada')
    const button = dialogButton('متابعة الدفع')
    button.click()
    button.click()
    await flushPromises()
    resolvePay({ status: 201, data: paymentOf() })
    await flushPromises()

    const posts = requests.filter((request) => request.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0]?.body).toEqual({ items: [21], method: 'mada', address_id: 3 })
    expect(assign).toHaveBeenCalledWith('https://pay.example/fake/6HT3Q8WKDN?provider=gateway')
  })

  it('offers a retry when the provider cannot be reached', async () => {
    useOrderServer(() => ({
      status: 502,
      message: 'تعذر الاتصال بمزود الدفع، حاول مرة أخرى.',
      data: { code: 'provider_unavailable' },
    }))
    const { wrapper } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    await pick(wrapper, 'tabby')
    dialogButton('متابعة الدفع').click()
    await flushPromises()

    expect(dialog().textContent).toContain('تعذر الاتصال بمزود الدفع')
    expect(dialogButton('المحاولة مرة أخرى')).toBeDefined()
  })

  it('pays from the wallet and opens the payment page', async () => {
    useOrderServer(() => ({ status: 201, data: paymentOf({ method: 'wallet', status: 'paid' }) }), {
      ...optionsOf(items),
      wallet_balance: '500.00',
    })
    const { wrapper, router } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    await pick(wrapper, 'wallet')
    dialogButton('الدفع').click()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/payments/6HT3Q8WKDN')
  })

  it('opens the transfer details after choosing bank transfer', async () => {
    useOrderServer(() => ({
      status: 201,
      data: paymentOf({ method: 'bank_transfer', status: 'awaiting_receipt' }),
    }))
    const { wrapper, router } = await mountView(PaymentView, '/checkout/payment?order=7KQ2M9XH4P')

    await pick(wrapper, 'bank_transfer')
    dialogButton('متابعة الدفع').click()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(
      '/checkout/payment/bank-transfer?payment=6HT3Q8WKDN',
    )
  })
})

describe('payment status page', () => {
  it('shows a paid payment with its details', async () => {
    useFakeApi(() => ({
      data: paymentOf({ status: 'paid', status_label: 'مدفوعة', paid_at: '2026-12-07T10:00:00Z' }),
    }))
    const { wrapper } = await mountView(PaymentResultView, '/payments/6HT3Q8WKDN')

    expect(wrapper.get('h2').text()).toBe('مدفوعة')
    expect(wrapper.text()).toContain('6HT3Q8WKDN')
    expect(wrapper.text()).toContain('7KQ2M9XH4P')
    expect(wrapper.text()).toContain('الذهاب إلى الطلبات')
  })

  it('offers another method after a failed payment', async () => {
    useFakeApi(() => ({ data: paymentOf({ status: 'failed', status_label: 'فشلت' }) }))
    const { wrapper } = await mountView(PaymentResultView, '/payments/6HT3Q8WKDN')

    const link = wrapper.findAll('a').find((anchor) => anchor.text() === 'اختر طريقة أخرى')
    expect(link?.attributes('href')).toBe('/checkout/payment?order=7KQ2M9XH4P')
  })

  it('leads a transfer waiting for its receipt to the upload, with the rejection reason', async () => {
    useFakeApi(() => ({
      data: paymentOf({
        method: 'bank_transfer',
        status: 'awaiting_receipt',
        status_label: 'بانتظار الإيصال',
        receipts: [
          {
            id: 1,
            status: 'rejected',
            status_label: 'مرفوض',
            rejection_reason: 'الإيصال غير واضح',
            uploaded_at: '2026-12-07T09:00:00Z',
          },
        ],
      }),
    }))
    const { wrapper } = await mountView(PaymentResultView, '/payments/6HT3Q8WKDN')

    expect(wrapper.text()).toContain('الإيصال غير واضح')
    const link = wrapper.findAll('a').find((anchor) => anchor.text() === 'رفع إيصال التحويل')
    expect(link?.attributes('href')).toBe('/checkout/payment/bank-transfer?payment=6HT3Q8WKDN')
  })

  it('says so when the payment does not exist', async () => {
    useFakeApi(() => ({ status: 404, message: 'غير موجود' }))
    const { wrapper } = await mountView(PaymentResultView, '/payments/NOPE')

    expect(wrapper.text()).toContain('لم نجد هذه الدفعة.')
  })
})

describe('bank transfer page', () => {
  const transfer = paymentOf({
    method: 'bank_transfer',
    method_label: 'تحويل بنكي',
    status: 'awaiting_receipt',
    hold_expires_at: null,
    bank: {
      bank_name: 'مصرف الراجحي',
      bank_code: '80',
      account_name: 'AutoX',
      iban: 'SA4420000001234567891234',
    },
    receipts: [],
  })

  it('shows the account, the amount and the payment code, then uploads the receipt', async () => {
    const { requests } = useFakeApi((request) =>
      request.method === 'POST'
        ? {
            status: 201,
            message: 'تم رفع الإيصال وهو قيد المراجعة.',
            data: { ...transfer, status: 'under_review' },
          }
        : { data: transfer },
    )
    const { wrapper, router } = await mountView(
      BankTransferView,
      '/checkout/payment/bank-transfer?payment=6HT3Q8WKDN',
    )

    expect(wrapper.text()).toContain('مصرف الراجحي')
    expect(wrapper.find('img[alt="مصرف الراجحي"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('SA4420000001234567891234')
    expect(wrapper.text()).toContain('6HT3Q8WKDN')

    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    const receipt = new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' })
    Object.defineProperty(input.element, 'files', { value: [receipt] })
    await input.trigger('change')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    // The design asks for the transfer's reference and day too.
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0)
    expect(wrapper.findAll('[aria-invalid="true"]')).toHaveLength(2)

    await wrapper.get('input[dir="ltr"]').setValue(' FT-2026-001 ')
    await wrapper.get('input[placeholder="التاريخ"]').setValue('2026-12-07')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('payments/6HT3Q8WKDN/receipts')
    const sent = requests.at(-1)?.body as FormData
    expect(sent.get('transfer_reference')).toBe('FT-2026-001')
    expect(sent.get('transferred_on')).toBe('2026-12-07')
    expect((sent.get('file') as File).name).toBe('receipt.pdf')
    // The design's confirmation, then «متابعة حالة الطلب» to the order.
    expect(dialog().textContent).toContain('تم الارسال بنجاح')
    dialogButton('متابعة حالة الطلب').click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(`/orders/${transfer.order_reference}`)
  })

  it("shows the server's refusal of the transfer day under that field", async () => {
    useFakeApi((request) =>
      request.method === 'POST'
        ? {
            status: 422,
            message: 'تاريخ التحويل لا يمكن أن يكون بعد اليوم.',
            data: [{ transferred_on: ['تاريخ التحويل لا يمكن أن يكون بعد اليوم.'] }],
          }
        : { data: transfer },
    )
    const { wrapper } = await mountView(
      BankTransferView,
      '/checkout/payment/bank-transfer?payment=6HT3Q8WKDN',
    )

    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input.element, 'files', {
      value: [new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' })],
    })
    await input.trigger('change')
    await wrapper.get('input[dir="ltr"]').setValue('FT-2026-001')
    await wrapper.get('input[placeholder="التاريخ"]').setValue('2026-12-09')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#transfer-date-error').text()).toBe(
      'تاريخ التحويل لا يمكن أن يكون بعد اليوم.',
    )
    expect(wrapper.findAll('[role="alert"]').map((alert) => alert.text())).not.toContain(
      'تاريخ التحويل لا يمكن أن يكون بعد اليوم.',
    )
  })

  it('goes to the payment page when the payment no longer takes a receipt', async () => {
    useFakeApi(() => ({ data: { ...transfer, status: 'under_review' } }))
    const { router } = await mountView(
      BankTransferView,
      '/checkout/payment/bank-transfer?payment=6HT3Q8WKDN',
    )

    expect(router.currentRoute.value.fullPath).toBe('/payments/6HT3Q8WKDN')
  })
})
