import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { orderItem, paymentOf } from '@/__tests__/support/payments'
import {
  acceptsReceipt,
  fetchPaymentIssue,
  fetchPayments,
  fetchPaymentOptions,
  issueOf,
  openPayment,
  summarize,
  toPaymentRow,
  uploadReceipt,
  type PaymentListEntry,
} from '@/services/api/payments'

function listed(overrides: Partial<PaymentListEntry> = {}): PaymentListEntry {
  return {
    reference: '6HT3Q8WKDN',
    order_reference: '7KQ2M9XH4P',
    method: 'bank_transfer',
    method_label: 'تحويل بنكي',
    status: 'awaiting_receipt',
    status_label: 'بانتظار الإيصال',
    items_count: 1,
    total: '2300.00',
    received: '0.00',
    remaining: null,
    receipt: null,
    created_at: '2026-12-07T08:00:00Z',
    paid_at: null,
    ...overrides,
  }
}

describe('payments API', () => {
  it('asks for the methods of the chosen items, as repeated `items[]`', async () => {
    const { requests } = useFakeApi(() => ({ data: {} }))

    await fetchPaymentOptions('7KQ2M9XH4P', [21, 22])

    expect(requests[0]?.path).toBe('orders/7KQ2M9XH4P/payment-options?items[]=21&items[]=22')
  })

  it('opens a payment with the items and the method, and the address only when known', async () => {
    const { requests } = useFakeApi(() => ({ status: 201, data: paymentOf() }))

    await openPayment('7KQ2M9XH4P', { items: [21], method: 'mada', address_id: null })
    await openPayment('7KQ2M9XH4P', { items: [21], method: 'wallet', address_id: 3 })

    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      ['POST', 'orders/7KQ2M9XH4P/payments', { items: [21], method: 'mada' }],
      ['POST', 'orders/7KQ2M9XH4P/payments', { items: [21], method: 'wallet', address_id: 3 }],
    ])
  })

  it('uploads the receipt as the `file` field and keeps the server message', async () => {
    const { requests } = useFakeApi(() => ({
      status: 201,
      message: 'تم رفع الإيصال وهو قيد المراجعة.',
      data: paymentOf({ method: 'bank_transfer', status: 'under_review' }),
    }))
    const receipt = new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' })

    const reply = await uploadReceipt('6HT3Q8WKDN', {
      file: receipt,
      transferReference: '',
      transferredOn: '',
    })

    const [request] = requests
    expect(request?.path).toBe('payments/6HT3Q8WKDN/receipts')
    const form = request?.body
    expect(form).toBeInstanceOf(FormData)
    expect(form instanceof FormData ? form.get('file') : null).toBeInstanceOf(File)
    // Left empty, the transfer's reference and day are not sent.
    expect(form instanceof FormData ? [...form.keys()] : []).toEqual(['file'])
    expect(reply.message).toBe('تم رفع الإيصال وهو قيد المراجعة.')
    expect(reply.data.status).toBe('under_review')
  })

  it('tells a rejected receipt and a short transfer from the payments that need nothing', () => {
    const rejected = {
      id: 5,
      status: 'rejected' as const,
      status_label: 'مرفوض',
      rejection_reason: 'الإيصال غير واضح',
      uploaded_at: '2026-12-07T09:00:00Z',
    }
    expect(issueOf(listed({ receipt: rejected }))).toBe('paymentRejected')
    expect(issueOf(listed({ status: 'short', remaining: '300.00' }))).toBe('paymentIncomplete')
    expect(issueOf(listed())).toBeNull()
    expect(issueOf(listed({ status: 'under_review', receipt: { ...rejected, status: 'pending' } })))
      .toBeNull()
  })

  it("reads the items of the order's latest payment only when it has an issue", async () => {
    const { requests } = useFakeApi((request) =>
      request.path === 'orders/7KQ2M9XH4P/payments'
        ? {
            data: {
              order_reference: '7KQ2M9XH4P',
              payments: [listed({ status: 'short', remaining: '300.00' }), listed()],
            },
          }
        : { data: paymentOf({ items: [{ ...orderItem(21, 100, 1), amount: '100.00' }] }) },
    )

    await expect(fetchPaymentIssue('7KQ2M9XH4P')).resolves.toEqual({
      status: 'paymentIncomplete',
      payment: '6HT3Q8WKDN',
      itemIds: [21],
    })
    expect(requests.map((request) => request.path)).toEqual([
      'orders/7KQ2M9XH4P/payments',
      'payments/6HT3Q8WKDN',
    ])
  })

  it('searches by order number without the «#», never past the 30 characters the API takes', async () => {
    const { requests } = useFakeApi(() => ({ data: {} }))

    await fetchPayments(2, ' #hkg9 ')
    await fetchPayments(1, 'X'.repeat(40))
    await fetchPayments(1, '   ')

    expect(requests.map((request) => request.path)).toEqual([
      'payments?search=hkg9&page=2',
      `payments?search=${'X'.repeat(30)}&page=1`,
      'payments?page=1',
    ])
  })

  it('words a payment as the design does, and offers «استكمال الدفع» where the trader can act', () => {
    const date = (value: string | null | undefined) => `date:${value}`

    expect(toPaymentRow(listed(), date)).toEqual({
      id: '6HT3Q8WKDN',
      orderNumber: '7KQ2M9XH4P',
      status: { tone: 'pending', label: 'بانتظار الإيصال' },
      amount: 2300,
      methodKey: 'shop.payment.methods.bankTransfer',
      date: 'date:2026-12-07T08:00:00Z',
      complete: { name: 'checkout-bank-transfer', query: { payment: '6HT3Q8WKDN' } },
    })
    expect(
      toPaymentRow(listed({ status: 'under_review', status_label: 'قيد المراجعة' }), date),
    ).toMatchObject({ status: { tone: 'processing', label: 'قيد المراجعة' }, complete: undefined })
    expect(toPaymentRow(listed({ method: 'mada', status: 'pending' }), date).complete).toEqual({
      name: 'payment-result',
      params: { reference: '6HT3Q8WKDN' },
    })
    expect(toPaymentRow(listed({ method: 'wallet', status: 'paid' }), date)).toMatchObject({
      status: { tone: 'paid', key: 'paid' },
      complete: undefined,
    })
  })

  it('takes receipts only on a transfer waiting for one', () => {
    expect(acceptsReceipt({ method: 'bank_transfer', status: 'awaiting_receipt' })).toBe(true)
    expect(acceptsReceipt({ method: 'bank_transfer', status: 'short' })).toBe(true)
    expect(acceptsReceipt({ method: 'bank_transfer', status: 'under_review' })).toBe(false)
    expect(acceptsReceipt({ method: 'mada', status: 'pending' })).toBe(false)
  })

  it('sums the items so the summary rows add up to the amount charged', () => {
    const summary = summarize([orderItem(21, 289, 1), orderItem(22, 115, 2)], '519.00', '5.00')

    expect(summary.count).toBe(3)
    expect(summary.total).toBe(519)
    expect(summary.subtotal).toBeCloseTo(251.3 + 200 + 5, 2)
    expect(summary.subtotal + summary.vat).toBeCloseTo(519, 2)
  })
})
