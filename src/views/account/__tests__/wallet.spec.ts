import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { WalletEntry, Withdrawal } from '@/services/api/wallet'
import WalletView from '@/views/account/WalletView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
})

function entry(id: number, overrides: Partial<WalletEntry> = {}): WalletEntry {
  return {
    id,
    type: 'return_refund',
    type_label: 'استرداد مرتجع',
    amount: '200.00',
    order_reference: '7KQ2M9XH4P',
    note: null,
    status: null,
    created_at: '2026-12-01T12:00:00+03:00',
    ...overrides,
  }
}

async function mountWallet(
  withdrawals: Withdrawal[] = [],
  onCancel: () => FakeReply = () => ({ status: 404 }),
) {
  const server = useFakeApi((request) => {
    if (request.path.endsWith('/cancel')) {
      return onCancel()
    }
    if (request.path.startsWith('wallet?')) {
      return {
        data: {
          balance: '700.00',
          reserved: '500.00',
          entries: [
            entry(1),
            entry(2, {
              type: 'withdrawal',
              type_label: 'سحب',
              amount: '-500.00',
              order_reference: null,
              status: { value: 'pending', label: 'قيد التنفيذ' },
            }),
            entry(3, {
              type: 'withdrawal_reversal',
              type_label: 'إرجاع سحب',
              status: { value: 'cancelled', label: 'ملغى' },
            }),
          ],
          meta: { current_page: 1, last_page: 1, total: 3 },
        },
      }
    }
    if (request.path.startsWith('wallet/export')) {
      return { data: 'التاريخ,نوع العملية' }
    }
    if (request.path === 'withdrawals?page=1') {
      return {
        data: { withdrawals, meta: { current_page: 1, last_page: 1, total: withdrawals.length } },
      }
    }
    return { status: 404 }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/wallet', name: 'wallet', component: WalletView },
      { path: '/wallet/withdraw', name: 'wallet-withdraw', component: Page },
    ],
  })
  await router.replace('/wallet')
  const wrapper = mount(WalletView, { global: { plugins: [router, i18n, createPinia()] } })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

describe('wallet', () => {
  it("shows each movement's status as the design words it", async () => {
    const { wrapper } = await mountWallet()

    const rows = wrapper.findAll('tbody tr').map((row) => row.findAll('td').at(-1)?.text())
    expect(rows).toEqual(['مقبولة', 'قيد المراجعة', 'ملغى'])
  })

  it('asks for the chosen days and downloads the CSV of that period', async () => {
    const { wrapper, requests } = await mountWallet()
    const createObjectURL = vi.fn<() => string>(() => 'blob:wallet')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<() => void>() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const [from, to] = wrapper.findAll('input[type="date"]')
    await from!.setValue('2026-12-01')
    await to!.setValue('2026-12-02')
    await flushPromises()

    const read = requests.filter((request) => request.path.startsWith('wallet?')).at(-1)
    expect(read?.url.searchParams.get('from')).toBe('2026-12-01')
    expect(read?.url.searchParams.get('to')).toBe('2026-12-02')

    const download = wrapper.findAll('button').find((button) => button.text() === 'تحميل Excel')
    await download!.trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('wallet/export?from=2026-12-01&to=2026-12-02')
    expect(click).toHaveBeenCalled()
  })
})

const PENDING: Withdrawal = {
  reference: 'WD-2026-0001',
  amount: '500.00',
  status: { value: 'pending', label: 'قيد المراجعة' },
  payout_account: {
    iban_masked: 'SA03 **** 7519',
    iban_last4: '7519',
    account_holder: 'فهد العتيبي',
    bank_name: 'مصرف الإنماء',
  },
  can_cancel: true,
  decision_reason: null,
  transfer_reference: null,
  receipt_url: null,
  created_at: '2026-12-09T10:00:00+03:00',
  decided_at: null,
  cancelled_at: null,
}

const CANCELLED: Withdrawal = {
  ...PENDING,
  status: { value: 'cancelled', label: 'ملغى' },
  can_cancel: false,
  cancelled_at: '2026-12-10T10:00:00+03:00',
}

function dialogButton(label: string): HTMLButtonElement | undefined {
  return [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent?.trim() === label,
  )
}

async function pressCancel(wrapper: VueWrapper): Promise<void> {
  const cancel = wrapper.findAll('button').find((button) => button.text() === 'إلغاء الطلب')
  await cancel!.trigger('click')
  await flushPromises()
}

describe('«إلغاء الطلب» on a withdrawal', () => {
  it('asks first, and leaves the request on «لا»', async () => {
    const { wrapper, requests } = await mountWallet([PENDING], () => ({ data: CANCELLED }))

    await pressCancel(wrapper)

    expect(document.body.querySelector('[role="dialog"] h2')?.textContent).toBe('إلغاء طلب السحب؟')
    dialogButton('لا')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(requests.some((request) => request.path.endsWith('/cancel'))).toBe(false)
  })

  it('cancels on «نعم», closes the dialog and reads the balance again', async () => {
    const { wrapper, requests } = await mountWallet([PENDING], () => ({ data: CANCELLED }))
    const reads = () => requests.filter((request) => request.path.startsWith('wallet?')).length
    const before = reads()

    await pressCancel(wrapper)
    dialogButton('نعم، ألغِ الطلب')!.click()
    await flushPromises()

    expect(requests.find((request) => request.path.endsWith('/cancel'))).toMatchObject({
      method: 'POST',
      path: 'withdrawals/WD-2026-0001/cancel',
    })
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.findAll('button').some((button) => button.text() === 'إلغاء الطلب')).toBe(false)
    expect(reads()).toBe(before + 1)
  })

  it("stays open with the API's message once the admin has decided", async () => {
    const { wrapper } = await mountWallet([PENDING], () => ({
      status: 409,
      message: 'لم يعد بالإمكان إلغاء هذا الطلب.',
      data: { code: 'withdrawal_not_pending' },
    }))

    await pressCancel(wrapper)
    dialogButton('نعم، ألغِ الطلب')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe(
      'لم يعد بالإمكان إلغاء هذا الطلب.',
    )
  })
})
