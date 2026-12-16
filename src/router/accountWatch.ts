/** The least time between two checks, however often the person switches tabs. */
export const ACCOUNT_CHECK_MIN_GAP_MS = 60_000

/**
 * Runs `check` when the person comes back to the tab or its window, at most once per
 * {@link ACCOUNT_CHECK_MIN_GAP_MS}: an account suspended or rejected while a page stayed open goes
 * to its screen as soon as they look at it again. Nothing runs on a timer, so an open page sends
 * no request while nobody looks at it; any click that reaches the API is checked by its own reply
 * (`401`/`403`). Returns the function that stops watching.
 */
export function watchAccount(
  check: () => Promise<void>,
  now: () => number = Date.now,
  minGapMs = ACCOUNT_CHECK_MIN_GAP_MS,
): () => void {
  let last = now()
  let running = false

  async function onVisible(): Promise<void> {
    if (document.visibilityState !== 'visible' || running || now() - last < minGapMs) {
      return
    }
    running = true
    last = now()
    try {
      await check()
    } catch {
      // Offline, or the session ended: the API client's hooks already sent the person on.
    } finally {
      running = false
    }
  }

  const listener = () => void onVisible()
  document.addEventListener('visibilitychange', listener)
  // A window beside another one stays visible the whole time: only its focus says they are back.
  window.addEventListener('focus', listener)
  return () => {
    document.removeEventListener('visibilitychange', listener)
    window.removeEventListener('focus', listener)
  }
}
