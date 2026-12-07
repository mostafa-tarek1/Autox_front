import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import { ApiError } from '@/services/api/client'
import { fetchPayment, type Payment } from '@/services/api/payments'

/** The contract asks for a check every 2–3 seconds while the provider has not answered. */
export const PAYMENT_POLL_INTERVAL_MS = 2500

/**
 * Whether to ask again: only an electronic payment still `pending`, and only until its hold ends
 * (`hold_expires_at`); after that the scheduler settles it and a reload shows the result.
 */
export function shouldPoll(
  payment: Pick<Payment, 'status' | 'hold_expires_at'>,
  now: number,
): boolean {
  if (payment.status !== 'pending') {
    return false
  }
  if (!payment.hold_expires_at) {
    return true
  }
  const holdEnds = Date.parse(payment.hold_expires_at)
  return Number.isNaN(holdEnds) || holdEnds > now
}

/**
 * A payment read from `GET payments/{reference}`, which itself asks the provider while the payment
 * is pending: what the provider puts in the return URL is never trusted. Runs in the browser only
 * (from `onMounted`) and stops when the page goes away.
 */
export function usePaymentStatus(
  reference: MaybeRefOrGetter<string>,
  options: { interval?: number } = {},
) {
  const interval = options.interval ?? PAYMENT_POLL_INTERVAL_MS
  const payment = ref<Payment | null>(null)
  const error = ref<ApiError | null>(null)
  const isLoading = ref(true)

  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let active = false

  async function load(): Promise<void> {
    clearTimeout(timer)
    controller?.abort()
    const paymentReference = toValue(reference)
    if (!paymentReference) {
      return
    }
    const current = new AbortController()
    controller = current
    try {
      payment.value = await fetchPayment(paymentReference, current.signal)
      error.value = null
    } catch (caught) {
      if (current.signal.aborted) {
        return
      }
      error.value = caught instanceof ApiError ? caught : new ApiError(0, String(caught))
    } finally {
      if (!current.signal.aborted) {
        isLoading.value = false
      }
    }
    // A lost connection while pending is retried; any answer from the server is not.
    const lostConnection = error.value?.status === 0
    const known = payment.value
    if (active && known && shouldPoll(known, Date.now()) && (!error.value || lostConnection)) {
      timer = setTimeout(load, interval)
    }
  }

  function start(): void {
    active = true
    void load()
  }

  function stop(): void {
    active = false
    clearTimeout(timer)
    controller?.abort()
  }

  watch(
    () => toValue(reference),
    (next) => {
      // Leaving the page clears the route's reference just before it unmounts.
      if (!active || !next) {
        return
      }
      payment.value = null
      error.value = null
      isLoading.value = true
      void load()
    },
  )

  onMounted(start)
  onBeforeUnmount(stop)

  return { payment, error, isLoading, refresh: load, stop }
}
