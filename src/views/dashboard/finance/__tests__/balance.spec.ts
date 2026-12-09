import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type {
  SupplierEntryStatus,
  SupplierWallet,
  SupplierWalletEntry,
} from '@/services/api/supplier/wallet'
import BalanceView from '@/views/dashboard/finance/BalanceView.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

const wallet: SupplierWallet = {
  total: '300.00',
  restricted: '50.00',
  available: '250.00',
  reserved: '0.00',
  withdrawable: '250.00',
  withdrawals_held: null,
  min_withdrawal: '0.00',
  has_approved_iban: true,
}

const STATUS_LABELS: Record<SupplierEntryStatus, string> = {
  pending: 'بالانتظار',
  accepted: 'مقبول',
  deducted: 'تم الخصم',
}

function entry(
  id: number,
  type: string,
  bucket: 'restricted' | 'available',
  amount: string,
  status: SupplierEntryStatus,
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
    note: null,
    status: { value: status, label: STATUS_LABELS[status] },
    ...overrides,
  }
}

const entries = [
  entry(1, 'due_recorded', 'restricted', '3000.00', 'pending'),
  entry(2, 'due_cancelled', 'restricted', '-3000.00', 'deducted', {
    note: 'إلغاء قطعة من الطلب',
  }),
  entry(3, 'due_released', 'available', '1092.50', 'accepted'),
  entry(4, 'commission_charged', 'available', '-10.00', 'deducted'),
  entry(5, 'gateway_fee_charged', 'available', '-30.00', 'deducted'),
  entry(6, 'withdrawal', 'available', '-900.00', 'deducted', {
    order_number: null,
    withdrawal_reference: 'BTNRHUKB9Y',
  }),
]

async function mountBalance(
  walletReply: SupplierWallet = wallet,
  handler: (request: RecordedRequest) => FakeReply | undefined = () => undefined,
) {
  const server = useFakeApi(
    (request): FakeReply => {
      const reply = handler(request)
      if (reply) {
        return reply
      }
      if (request.path === 'supplier/wallet') {
        return { data: walletReply }
      }
      if (request.path.startsWith('supplier/wallet/entries')) {
        return { data: { entries, meta: { current_page: 1, last_page: 3, total: 46 } } }
      }
      if (request.path.startsWith('supplier/wallet/export')) {
        return { data: 'التاريخ,نوع العملية' }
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
const exportButton = (wrapper: VueWrapper) =>
  wrapper.findAll('button').find((button) => button.text() === 'تحميل Excel')!
const cards = (wrapper: VueWrapper) =>
  wrapper
    .find('section')
    .findAll(':scope > div')
    .map((card) => card.text())

async function sortBy(wrapper: VueWrapper, label: string): Promise<void> {
  await wrapper.find('button[aria-haspopup="menu"]').trigger('click')
  await wrapper
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === label)!
    .trigger('click')
  await flushPromises()
}

async function goToPage(wrapper: VueWrapper, label: string): Promise<void> {
  await wrapper
    .findAll('nav button')
    .find((button) => button.text() === label)!
    .trigger('click')
  await flushPromises()
}

const entryReads = (requests: RecordedRequest[]) =>
  requests.filter((request) => request.path.startsWith('supplier/wallet/entries'))

describe('supplier balance', () => {
  it('shows the total owed, the restricted dues and what can be withdrawn', async () => {
    const { wrapper, requests } = await mountBalance()

    expect(cards(wrapper)[0]).toContain('300.00')
    expect(cards(wrapper)[0]).toContain('اجمالي الرصيد')
    expect(cards(wrapper)[1]).toContain('50.00')
    expect(cards(wrapper)[2]).toContain('250.00')
    expect(withdrawButton(wrapper).attributes('disabled')).toBeUndefined()
    expect(
      requests.every((request) => request.headers.get('Authorization') === 'Bearer supplier-token'),
    ).toBe(true)
  })

  it("shows the API's total, negative when the available balance is", async () => {
    const { wrapper } = await mountBalance({
      ...wallet,
      total: '-25.50',
      restricted: '50.00',
      available: '-75.50',
      withdrawable: '0.00',
    })

    expect(cards(wrapper)[0]).toContain('-25.50')
  })

  it('reads each ledger entry as the design names it, with its status and note', async () => {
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
    expect(rows.map((cells) => cells[4])).toEqual([
      'لا يوجد',
      'إلغاء قطعة من الطلب',
      'لا يوجد',
      'لا يوجد',
      'لا يوجد',
      'لا يوجد',
    ])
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

    await goToPage(wrapper, '2')

    expect(requests.at(-1)?.path).toBe('supplier/wallet/entries?page=2')
  })

  it('asks the API for the chosen order, from the first page', async () => {
    const { wrapper, requests } = await mountBalance()
    await goToPage(wrapper, '2')

    await sortBy(wrapper, 'المبلغ: الأعلى')
    expect(entryReads(requests).at(-1)?.path).toBe('supplier/wallet/entries?page=1&sort=highest')

    await sortBy(wrapper, 'المبلغ: الأقل')
    expect(entryReads(requests).at(-1)?.path).toBe('supplier/wallet/entries?page=1&sort=lowest')
    // The rows stay in the order the API sent them (not re-sorted on the page).
    const references = wrapper.findAll('tbody tr').map((row) => row.find('td').text())
    expect(references.at(-1)).toBe('BTNRHUKB9Y')

    await sortBy(wrapper, 'الأقدم')
    expect(entryReads(requests).at(-1)?.path).toBe('supplier/wallet/entries?page=1&sort=oldest')

    await goToPage(wrapper, '2')
    expect(entryReads(requests).at(-1)?.path).toBe('supplier/wallet/entries?page=2&sort=oldest')
  })

  it("downloads the server's CSV of the whole ledger, without the order or the page", async () => {
    const { wrapper, requests } = await mountBalance()
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:supplier-wallet')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<() => void>() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await goToPage(wrapper, '2')
    await sortBy(wrapper, 'المبلغ: الأعلى')

    await exportButton(wrapper).trigger('click')
    await flushPromises()

    const exported = requests.at(-1)
    expect(exported?.path).toBe('supplier/wallet/export')
    expect(exported?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(link.href).toBe('blob:supplier-wallet')
    expect(link.download).toMatch(/^supplier_wallet_\d{8}\.csv$/)
  })

  it('says why the export was refused (10 a minute)', async () => {
    const { wrapper } = await mountBalance(wallet, (request) =>
      request.path.startsWith('supplier/wallet/export')
        ? { status: 429, message: 'حاول مرة أخرى بعد دقيقة' }
        : undefined,
    )

    await exportButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('حاول مرة أخرى بعد دقيقة')
    expect(exportButton(wrapper).attributes('disabled')).toBeUndefined()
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
