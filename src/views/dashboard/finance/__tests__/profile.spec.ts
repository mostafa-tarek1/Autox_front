import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { BankAccountList } from '@/services/api/bankAccounts'
import type { SupplierMe } from '@/services/api/supplier/account'
import ProfileView from '@/views/dashboard/finance/ProfileView.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

const FAKE_IBAN = 'SA0000000000000000000000'

const me: SupplierMe = {
  id: 3,
  organization_name: 'مؤسسة الاختبار للقطع',
  contact_name: 'مورد تجريبي',
  phone: '+966500000000',
  email: 'supplier@example.test',
  commercial_register: '0000000000',
  is_vat_registered: true,
  vat_number: '300000000000003',
  status: 'active',
  status_label: 'نشط',
  terms: { current_version: 1, accepted: true },
  readiness: { can_sell: true, blockers: [] },
  profile: { has_bank_account: true, bank_change_pending: false, has_pin: true },
}

const accounts: BankAccountList = {
  bank_accounts: [
    {
      id: 9,
      bank_name: 'مصرف الراجحي',
      iban: FAKE_IBAN,
      iban_masked: 'SA00 **** **** **** **** 0000',
      account_holder: 'مؤسسة الاختبار للقطع',
      status: 'approved',
      status_label: 'معتمد',
      is_default: true,
      rejection_reason: null,
      pending_change: null,
      change_rejection_reason: null,
      submitted_at: '2026-11-28T09:40:50.000000Z',
    },
  ],
  max: 5,
}

function reply(request: RecordedRequest): FakeReply {
  switch (request.path) {
    case 'supplier/me':
      return { data: me }
    case 'supplier/pin':
      return { data: { pin: '7391', pin_length: 4 } }
    case 'supplier/bank-accounts':
      return { data: accounts }
    default:
      return { status: 404 }
  }
}

async function mountProfile() {
  const server = useFakeApi(reply, { supplier: { getToken: () => 'supplier-token' } })
  const wrapper = mount(ProfileView, { global: { plugins: [i18n] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, ...server }
}

const card = (wrapper: VueWrapper, headingId: string) =>
  wrapper.find(`section[aria-labelledby="${headingId}"]`)

describe('supplier profile', () => {
  it('reads everything with the supplier session, and nothing from the trader account', async () => {
    const { requests } = await mountProfile()

    expect(requests.map((request) => request.path).sort()).toEqual([
      'supplier/bank-accounts',
      'supplier/me',
      'supplier/pin',
    ])
    expect(requests.map((request) => request.headers.get('Authorization'))).toEqual(
      requests.map(() => 'Bearer supplier-token'),
    )
  })

  it("shows the contact's and the organization's details from supplier/me", async () => {
    const { wrapper } = await mountProfile()

    const personal = card(wrapper, 'personal-title').text()
    expect(personal).toContain('مورد تجريبي')
    expect(personal).toContain('supplier@example.test')
    expect(personal).toContain('+966 500000000')

    const company = card(wrapper, 'company-title').text()
    expect(company).toContain('مؤسسة الاختبار للقطع')
    expect(company).toContain('300000000000003')
    expect(wrapper.text()).toContain('مصرف الراجحي')
  })

  it('opens the edit forms, saying the details cannot be changed from the account', async () => {
    const { wrapper, requests } = await mountProfile()
    const before = requests.length

    for (const headingId of ['personal-title', 'company-title']) {
      const edit = card(wrapper, headingId)
        .findAll('button')
        .find((button) => button.text() === 'تعديل')!
      expect(edit.attributes('disabled')).toBeUndefined()
      await edit.trigger('click')
      await flushPromises()

      const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1)!
      expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
        'لا يمكن تعديل هذه البيانات من حسابك حاليًا',
      )
      ;(dialog.querySelector('button[aria-label]') as HTMLButtonElement | null)?.click()
      await flushPromises()
    }

    expect(requests).toHaveLength(before)
  })
})
