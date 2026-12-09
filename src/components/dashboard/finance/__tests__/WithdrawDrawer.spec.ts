import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import WithdrawDrawer from '@/components/dashboard/finance/WithdrawDrawer.vue'
import { i18n } from '@/plugins/i18n'
import type { ApiBankAccount } from '@/services/api/bankAccounts'

const FAKE_IBAN = 'SA0000000000000000000000'

function account(id: number, overrides: Partial<ApiBankAccount> = {}): ApiBankAccount {
  return {
    id,
    bank_name: 'مصرف الراجحي',
    iban: FAKE_IBAN,
    iban_masked: 'SA******************0000',
    account_holder: 'مؤسسة الاختبار',
    status: 'approved',
    status_label: 'معتمد',
    is_default: false,
    rejection_reason: null,
    pending_change: null,
    change_rejection_reason: null,
    submitted_at: null,
    ...overrides,
  }
}

const challenge = (token: string) => ({
  otp_token: token,
  identifier: '+966500000000',
  masked_identifier: '+966******000',
  channel: 'phone',
  code_length: 4,
  expires_at: '2026-12-09T10:05:00.000000Z',
})

const accounts = [
  account(7),
  account(9, { is_default: true }),
  account(11, { status: 'pending', status_label: 'قيد المراجعة' }),
]

function serve(override: (request: RecordedRequest) => FakeReply | undefined = () => undefined) {
  return useFakeApi(
    (request) =>
      override(request) ??
      (() => {
        const route = `${request.method} ${request.path}`
        switch (route) {
          case 'GET supplier/bank-accounts':
            return { data: { bank_accounts: accounts, max: 5 } }
          case 'GET supplier/bank-accounts/banks':
            return { data: { banks: [{ code: '80', name: 'مصرف الراجحي' }] } }
          case 'POST supplier/withdrawals/code':
            return { data: challenge('withdraw-otp') }
          case 'POST supplier/withdrawals':
            return {
              status: 201,
              data: { reference: 'BTNRHUKB9Y', amount: '100.00', status: { value: 'pending' } },
            }
          case 'POST supplier/bank-accounts/code':
            return { data: challenge('account-otp') }
          case 'POST supplier/bank-accounts':
            return { status: 201, data: { bank_accounts: [...accounts, account(12)], max: 5 } }
          default:
            return { status: 404 }
        }
      })(),
    { supplier: { getToken: () => 'supplier-token' } },
  )
}

async function openDrawer(props: { withdrawable?: number; minimum?: number } = {}) {
  const wrapper = mount(WithdrawDrawer, {
    props: { open: false, withdrawable: 250, ...props },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

const dialogs = () => [...document.querySelectorAll('[role="dialog"]')] as HTMLElement[]
const drawer = () => dialogs()[0]!
const button = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === label,
  ) as HTMLButtonElement

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

/** Types the code in the last dialog: the last digit sends it. */
async function typeCode(code: string) {
  const otp = dialogs().at(-1)!
  await type(otp.querySelector('input') as HTMLInputElement, code)
  await flushPromises()
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('WithdrawDrawer', () => {
  it('offers only the approved accounts, with the default one selected', async () => {
    serve()
    const wrapper = await openDrawer()
    const radios = [...drawer().querySelectorAll('input[type="radio"]')] as HTMLInputElement[]

    expect(radios.map((radio) => radio.value)).toEqual(['7', '9'])
    expect(radios.find((radio) => radio.checked)?.value).toBe('9')
    wrapper.unmount()
  })

  it('checks the amount against the withdrawable balance and the minimum first', async () => {
    const { requests } = serve()
    const wrapper = await openDrawer({ minimum: 50 })
    const amount = drawer().querySelector('input[inputmode="decimal"]') as HTMLInputElement

    await type(amount, '300')
    button(drawer(), 'ارسال الطلب').click()
    await flushPromises()
    expect(drawer().textContent).toContain('المبلغ اكبر من الرصيد القابل للسحب')

    await type(amount, '10')
    button(drawer(), 'ارسال الطلب').click()
    await flushPromises()
    expect(drawer().textContent).toContain('أقل مبلغ للسحب 50.00 ريال')

    expect(requests.some((request) => request.path === 'supplier/withdrawals/code')).toBe(false)
    wrapper.unmount()
  })

  it('asks for the SMS code, then sends the amount to the chosen account with it', async () => {
    const { requests } = serve()
    const wrapper = await openDrawer()

    await type(drawer().querySelector('input[inputmode="decimal"]')!, '100.505')
    button(drawer(), 'ارسال الطلب').click()
    await flushPromises()
    expect(requests.at(-1)).toMatchObject({ method: 'POST', path: 'supplier/withdrawals/code' })
    expect(requests.at(-1)?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(wrapper.emitted('submitted')).toBeUndefined()

    await typeCode('1234')

    const sent = requests.find(
      (request) => request.method === 'POST' && request.path === 'supplier/withdrawals',
    )
    expect(sent?.body).toEqual({
      amount: '100.50',
      otp_token: 'withdraw-otp',
      code: '1234',
      bank_account_id: 9,
    })
    expect(wrapper.emitted('submitted')?.[0]?.[0]).toMatchObject({ reference: 'BTNRHUKB9Y' })
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    wrapper.unmount()
  })

  it('says why the request is refused before any code is sent', async () => {
    serve((request) =>
      request.path === 'supplier/withdrawals/code'
        ? {
            status: 422,
            message: 'السحب من محفظتك معلَّق، تواصل مع أوتوكس.',
            data: { code: 'withdrawals_held' },
          }
        : undefined,
    )
    const wrapper = await openDrawer()

    await type(drawer().querySelector('input[inputmode="decimal"]')!, '100')
    button(drawer(), 'ارسال الطلب').click()
    await flushPromises()

    expect(drawer().querySelector('[role="alert"]')?.textContent).toContain(
      'السحب من محفظتك معلَّق، تواصل مع أوتوكس.',
    )
    expect(dialogs()).toHaveLength(1)
    wrapper.unmount()
  })

  it('sends a new account for review with its own code instead of selecting it', async () => {
    const { requests } = serve()
    const wrapper = await openDrawer()

    button(drawer(), 'اضف حساب اخر').click()
    await flushPromises()
    const select = drawer().querySelector('select') as HTMLSelectElement
    select.selectedIndex = 1
    select.dispatchEvent(new Event('change'))
    const [beneficiary, iban] = [...drawer().querySelectorAll('input')] as HTMLInputElement[]
    await type(beneficiary!, 'مؤسسة الاختبار')
    await type(iban!, FAKE_IBAN)
    button(drawer(), 'اضافة').click()
    await flushPromises()
    expect(requests.at(-1)).toMatchObject({ method: 'POST', path: 'supplier/bank-accounts/code' })

    await typeCode('1234')

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: 'supplier/bank-accounts',
      body: {
        bank_name: 'مصرف الراجحي',
        iban: FAKE_IBAN,
        account_holder: 'مؤسسة الاختبار',
        otp_token: 'account-otp',
        code: '1234',
      },
    })
    expect(drawer().textContent).toContain('تم ارسال بيانات الحساب')
    // The supplier's accounts open with the supplier's session, never the trader's.
    const accountCalls = requests.filter((request) =>
      request.path.startsWith('supplier/bank-accounts'),
    )
    expect(accountCalls.map((request) => request.headers.get('Authorization'))).toEqual(
      accountCalls.map(() => 'Bearer supplier-token'),
    )
    wrapper.unmount()
  })
})
