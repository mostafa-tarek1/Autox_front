import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { orderItem, paymentOf } from '@/__tests__/support/payments'
import {
  acceptsReceipt,
  fetchPaymentOptions,
  openPayment,
  summarize,
  uploadReceipt,
} from '@/services/api/payments'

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

    const reply = await uploadReceipt('6HT3Q8WKDN', receipt)

    const [request] = requests
    expect(request?.path).toBe('payments/6HT3Q8WKDN/receipts')
    const form = request?.body
    expect(form).toBeInstanceOf(FormData)
    expect(form instanceof FormData ? form.get('file') : null).toBeInstanceOf(File)
    expect(reply.message).toBe('تم رفع الإيصال وهو قيد المراجعة.')
    expect(reply.data.status).toBe('under_review')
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
