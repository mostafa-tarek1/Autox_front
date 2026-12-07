import { useIntervalFn } from '@vueuse/core'
import { ref } from 'vue'

/**
 * Seconds before the server takes a request for another code. Started from the code's
 * `verification.resend_available_at`, or from a `429`'s `retry_after_seconds` when the device's
 * clock was ahead of the server's.
 */
export function useResendCountdown() {
  const seconds = ref(0)

  const { pause, resume } = useIntervalFn(
    () => {
      seconds.value = Math.max(0, seconds.value - 1)
      if (!seconds.value) {
        pause()
      }
    },
    1000,
    { immediate: false },
  )

  function waitFor(wait: number | null | undefined): void {
    if (typeof wait !== 'number' || !(wait > 0)) {
      return
    }
    seconds.value = Math.ceil(wait)
    resume()
  }

  /** Counts down to `at` (ISO time); nothing when it is missing or past. */
  function waitUntil(at: string | null | undefined): void {
    if (at) {
      waitFor((Date.parse(at) - Date.now()) / 1000)
    }
  }

  return { seconds, waitFor, waitUntil }
}
