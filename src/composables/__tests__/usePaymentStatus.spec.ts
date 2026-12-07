import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { paymentOf } from '@/__tests__/support/payments'
import {
  PAYMENT_POLL_INTERVAL_MS,
  shouldPoll,
  usePaymentStatus,
} from '@/composables/usePaymentStatus'

function mountStatus() {
  let state!: ReturnType<typeof usePaymentStatus>
  const Host = defineComponent({
    setup() {
      state = usePaymentStatus('6HT3Q8WKDN')
      return () => h('div')
    },
  })
  const wrapper = mount(Host)
  return { wrapper, state: () => state }
}

describe('shouldPoll', () => {
  const now = Date.parse('2026-12-07T10:00:00Z')

  it('asks again only while pending and before the hold ends', () => {
    expect(shouldPoll({ status: 'pending', hold_expires_at: '2026-12-07T10:30:00Z' }, now)).toBe(
      true,
    )
    expect(shouldPoll({ status: 'pending', hold_expires_at: '2026-12-07T09:59:00Z' }, now)).toBe(
      false,
    )
    expect(shouldPoll({ status: 'pending', hold_expires_at: null }, now)).toBe(true)
    expect(shouldPoll({ status: 'paid', hold_expires_at: '2026-12-07T10:30:00Z' }, now)).toBe(false)
    expect(shouldPoll({ status: 'awaiting_receipt', hold_expires_at: null }, now)).toBe(false)
  })
})

describe('usePaymentStatus', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('reads the payment again every 2.5 s while pending, and stops once it settles', async () => {
    const replies: FakeReply[] = [
      { data: paymentOf() },
      { data: paymentOf() },
      { data: paymentOf({ status: 'paid', status_label: 'مدفوعة' }) },
    ]
    const { requests } = useFakeApi(
      () => replies.shift() ?? { data: paymentOf({ status: 'paid' }) },
    )
    const { state } = mountStatus()

    await flushPromises()
    expect(state().payment.value?.status).toBe('pending')
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS)
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS)

    expect(state().payment.value?.status).toBe('paid')
    expect(requests).toHaveLength(3)
    expect(requests.every((request) => request.path === 'payments/6HT3Q8WKDN')).toBe(true)

    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS * 4)
    expect(requests).toHaveLength(3)
  })

  it('stops asking when the page goes away', async () => {
    const { requests } = useFakeApi(() => ({ data: paymentOf() }))
    const { wrapper } = mountStatus()

    await flushPromises()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS * 3)

    expect(requests).toHaveLength(1)
  })

  it('does not ask again for a payment that is not there', async () => {
    const { requests } = useFakeApi(() => ({ status: 404, message: 'غير موجود' }))
    const { state } = mountStatus()

    await flushPromises()
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS * 3)

    expect(state().error.value?.status).toBe(404)
    expect(state().payment.value).toBeNull()
    expect(requests).toHaveLength(1)
  })

  it('keeps asking through a lost connection while the payment is pending', async () => {
    let calls = 0
    const { requests } = useFakeApi(() => {
      calls += 1
      if (calls === 2) {
        throw new TypeError('Failed to fetch')
      }
      return { data: paymentOf(calls >= 3 ? { status: 'paid' } : {}) }
    })
    const { state } = mountStatus()

    await flushPromises()
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS)
    await vi.advanceTimersByTimeAsync(PAYMENT_POLL_INTERVAL_MS)

    expect(requests).toHaveLength(3)
    expect(state().payment.value?.status).toBe('paid')
  })
})
