import { afterEach, describe, expect, it, vi } from 'vitest'

import { watchAccount } from '@/router/accountWatch'

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  setVisibility('visible')
})

describe('checking the account when the person comes back', () => {
  it('checks on coming back to the tab, at most once a minute, and never on its own', async () => {
    let clock = 0
    const check = vi.fn<() => Promise<void>>(async () => {})
    stop = watchAccount(check, () => clock)

    // Open and idle: nothing is sent.
    clock = 10 * 60_000
    expect(check).not.toHaveBeenCalled()

    setVisibility('hidden')
    setVisibility('visible')
    await Promise.resolve()
    expect(check).toHaveBeenCalledTimes(1)

    // Back again 20 seconds later: too soon.
    clock += 20_000
    setVisibility('hidden')
    setVisibility('visible')
    expect(check).toHaveBeenCalledTimes(1)

    clock += 60_000
    setVisibility('hidden')
    setVisibility('visible')
    expect(check).toHaveBeenCalledTimes(2)
  })

  it('does not check right after the page opened, nor once stopped', () => {
    const check = vi.fn<() => Promise<void>>(async () => {})
    let clock = 0
    stop = watchAccount(check, () => clock)

    clock = 30_000
    setVisibility('visible')
    expect(check).not.toHaveBeenCalled()

    stop()
    clock = 5 * 60_000
    setVisibility('visible')
    expect(check).not.toHaveBeenCalled()
  })

  it('checks when its window gets the focus back, sharing the same limit', async () => {
    let clock = 0
    const check = vi.fn<() => Promise<void>>(async () => {})
    stop = watchAccount(check, () => clock)

    clock = 60_000
    window.dispatchEvent(new Event('focus'))
    // Coming back to a hidden tab fires both events: one check.
    setVisibility('visible')
    await Promise.resolve()
    expect(check).toHaveBeenCalledTimes(1)

    stop()
    clock = 5 * 60_000
    window.dispatchEvent(new Event('focus'))
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('survives a failed check', async () => {
    let clock = 0
    const check = vi.fn<() => Promise<void>>(async () => {
      throw new Error('offline')
    })
    stop = watchAccount(check, () => clock)

    clock = 60_000
    setVisibility('visible')
    await Promise.resolve()
    clock = 120_000
    setVisibility('visible')
    expect(check).toHaveBeenCalledTimes(2)
  })
})
