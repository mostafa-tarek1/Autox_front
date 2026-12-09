import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { SupplierWallet, SupplierWalletEntry } from '@/services/api/supplier/wallet'
import BalanceView from '@/views/dashboard/finance/BalanceView.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

const wallet: SupplierWallet = {
  restricted: '50.00',
  available: '250.00',
  reserved: '0.00',
  withdrawable: '250.00',
  withdrawals_held: null,
  min_withdrawal: '0.00',
  has_approved_iban: true,
}

function entry(
  id: number,
  type: string,
  bucket: 'restricted' | 'available',
  amount: string,
  overrides: Partial<SupplierWalletEntry> = {},
): SupplierWalletEntry {
  return {
    id,
    type: { value: type, label: `label:${type}` },
    bucket: { value: bucket, label: bucket },
    amount,
    order_number: 'XKC9B2JR3E',
    withdrawal_reference: null,
    created_at: '2026-11-28T21:40:50.000000Z',
    ...overrides,
  }
}

const entries = [
  entry(1, 'due_recorded', 'restricted', '3000.00'),
  entry(2, 'due_cancelled', 'restricted', '-3000.00'),
  entry(3, 'due_released', 'available', '1092.50'),
  entry(4, 'commission_charged', 'available', '-10.00'),
  entry(5, 'gateway_fee_charged', 'available', '-30.00'),
  entry(6, 'withdrawal', 'available', '-900.00', {
    order_number: null,
    withdrawal_reference: 'BTNRHUKB9Y',
  }),
]

async function mountBalance(walletReply: SupplierWallet = wallet) {
  const server = useFakeApi(
    (request): FakeReply => {
      if (request.path === 'supplier/wallet') {
        return { data: walletReply }
      }
      if (request.path.startsWith('supplier/wallet/entries')) {
        return { data: { entries, meta: { current_page: 1, last_page: 3, total: 46 } } }
      }
      return { status: 404 }
    },
    { supplier: { getToken: () => 'supplier-token' } },
  )
  const wrapper = mount(BalanceView, { global: { plugins: [i18n] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, ...server }
}

const withdrawButton = (wrapper: VueWrapper) =>
  wrapper.findAll('button').find((button) => button.text() === 'طلب سحب')!

describe('supplier balance', () => {
  it('shows the total owed, the restricted dues and what can be withdrawn', async () => {
    const { wrapper, requests } = await mountBalance()

    const cards = wrapper
      .find('section')
      .findAll(':scope > div')
      .map((card) => card.text())
    expect(cards[0]).toContain('300.00')
    expect(cards[0]).toContain('اجمالي الرصيد')
    expect(cards[1]).toContain('50.00')
    expect(cards[2]).toContain('250.00')
    expect(withdrawButton(wrapper).attributes('disabled')).toBeUndefined()
    expect(
      requests.every((request) => request.headers.get('Authorization') === 'Bearer supplier-token'),
    ).toBe(true)
  })

  it('reads each ledger entry as the design names it, its status from its bucket', async () => {
    const { wrapper } = await mountBalance()

    const rows = wrapper
      .findAll('tbody tr')
      .map((row) => row.findAll('td').map((cell) => cell.text()))
    expect(rows.map((cells) => cells[0])).toEqual([
      'XKC9B2JR3E',
      'XKC9B2JR3E',
      'XKC9B2JR3E',
      'XKC9B2JR3E',
      'XKC9B2JR3E',
      'BTNRHUKB9Y',
    ])
    expect(rows.map((cells) => cells[2])).toEqual([
      'بيع قطع غيار',
      'مرتجعات',
      'label:due_released',
      'خصم عمولة المنصة',
      'خصم رسوم بطاقة الدفع',
      'سحب من الرصيد',
    ])
    // Riyadh day of 2026-11-28T21:40Z.
    expect(rows[0]?.[3]).toBe('29/11/2026')
    expect(rows.map((cells) => cells[5])).toEqual([
      'بالانتظار',
      'تم الخصم',
      'مقبول',
      'تم الخصم',
      'تم الخصم',
      'تم الخصم',
    ])
  })

  it('pages through the ledger with the API', async () => {
    const { wrapper, requests } = await mountBalance()

    const pageTwo = wrapper.findAll('nav button').find((button) => button.text() === '2')
    await pageTwo!.trigger('click')
    await flushPromises()

    expect(requests.at(-1)?.path).toBe('supplier/wallet/entries?page=2')
  })

  it('holds the withdraw button while the admin holds withdrawals, and says why', async () => {
    const { wrapper } = await mountBalance({
      ...wallet,
      withdrawable: '0.00',
      withdrawals_held: { reason: 'مراجعة الحساب', since: '2026-11-28T09:40:50.000000Z' },
    })

    expect(wrapper.find('[role="status"]').text()).toContain('مراجعة الحساب')
    expect(withdrawButton(wrapper).attributes('disabled')).toBeDefined()
  })
})
