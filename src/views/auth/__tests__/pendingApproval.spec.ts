import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import type { TraderAccountStatus } from '@/services/api/client'
import { TOKEN_STORAGE_KEY } from '@/stores/auth'
import PendingApprovalView from '@/views/auth/PendingApprovalView.vue'

import { mountAt, rejectedAccount, unmountAll } from './authKit'

/** `GET traders/me` answers each status in turn, then keeps the last. */
function useStatuses(...statuses: TraderAccountStatus[]) {
  let call = 0
  return useFakeApi((request) => {
    if (request.method === 'GET' && request.path === 'traders/me') {
      const status = statuses[Math.min(call++, statuses.length - 1)]!
      return { data: rejectedAccount({ status, status_reason: null, can_resubmit: false }) }
    }
    return { status: 404, message: 'غير موجود' }
  })
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-token')
  setVisibility('visible')
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  unmountAll()
  vi.useRealTimers()
})

describe('waiting for approval', () => {
  it('goes to the platform once the admin approved the account, even before it opens', async () => {
    const { requests } = useStatuses('approved')
    const { router } = await mountAt(PendingApprovalView, '/pending-approval')

    expect(requests.map((request) => request.path)).toEqual(['traders/me'])
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('asks again every 30 seconds while in view, and leaves once approved', async () => {
    const { requests } = useStatuses('under_review', 'under_review', 'approved')
    const { router, wrapper } = await mountAt(PendingApprovalView, '/pending-approval')
    expect(router.currentRoute.value.name).toBe('pending-approval')
    expect(wrapper.text()).toContain('بانتظار اعتماد الادارة')

    vi.advanceTimersByTime(30_000)
    await flushPromises()
    expect(requests).toHaveLength(2)
    expect(router.currentRoute.value.name).toBe('pending-approval')

    vi.advanceTimersByTime(30_000)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('asks when the trader comes back to the tab, not while it is hidden', async () => {
    const { requests } = useStatuses('under_review', 'approved')
    const { router } = await mountAt(PendingApprovalView, '/pending-approval')

    setVisibility('hidden')
    vi.advanceTimersByTime(90_000)
    await flushPromises()
    expect(requests).toHaveLength(1)

    setVisibility('visible')
    await flushPromises()
    expect(requests).toHaveLength(2)
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('shows a rejection or a suspension on its own screen', async () => {
    useStatuses('rejected')
    const rejected = await mountAt(PendingApprovalView, '/pending-approval')
    expect(rejected.router.currentRoute.value.name).toBe('account-rejected')
    unmountAll()

    useStatuses('suspended')
    const suspended = await mountAt(PendingApprovalView, '/pending-approval')
    expect(suspended.router.currentRoute.value.name).toBe('account-suspended')
  })

  it('only shows the message without a session', async () => {
    localStorage.clear()
    const { requests } = useStatuses('approved')
    const { router } = await mountAt(PendingApprovalView, '/pending-approval')

    vi.advanceTimersByTime(30_000)
    await flushPromises()
    expect(requests).toEqual([])
    expect(router.currentRoute.value.name).toBe('pending-approval')
  })
})
