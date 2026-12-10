import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { ApiBankAccount } from '@/services/api/bankAccounts'
import AccountBankView from '@/views/account/AccountBankView.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

const ACCOUNT: ApiBankAccount = {
  id: 4,
  bank_name: 'مصرف الإنماء',
  iban: 'SA0380000000608010167519',
  iban_masked: 'SA03 **** 7519',
  account_holder: 'فهد العتيبي',
  status: 'approved',
  status_label: 'معتمد',
  is_default: true,
  rejection_reason: null,
  pending_change: null,
  change_rejection_reason: null,
  submitted_at: '2026-12-01T09:00:00+03:00',
}

async function mountBank(onDelete: () => FakeReply) {
  const { requests } = useFakeApi((request) =>
    request.method === 'DELETE' ? onDelete() : { data: { bank_accounts: [ACCOUNT], max: 5 } },
  )
  const wrapper = mount(AccountBankView, {
    global: { plugins: [i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, requests }
}

function dialogButton(label: string): HTMLButtonElement | undefined {
  return [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent?.trim() === label,
  )
}

async function pressDelete(wrapper: VueWrapper): Promise<void> {
  await wrapper.get('button[aria-label="حذف حساب مصرف الإنماء"]').trigger('click')
  await flushPromises()
}

describe('«حذف» a bank account', () => {
  it('asks first, and keeps the account on «لا»', async () => {
    const { wrapper, requests } = await mountBank(() => ({ data: { bank_accounts: [], max: 5 } }))

    await pressDelete(wrapper)

    expect(document.body.querySelector('[role="dialog"] h2')?.textContent).toBe(
      'حذف الحساب البنكي؟',
    )
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false)

    dialogButton('لا')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false)
    expect(wrapper.text()).toContain('فهد العتيبي')
  })

  it('deletes on «نعم» and closes the dialog', async () => {
    const { wrapper, requests } = await mountBank(() => ({ data: { bank_accounts: [], max: 5 } }))

    await pressDelete(wrapper)
    dialogButton('نعم، احذف الحساب')!.click()
    await flushPromises()

    expect(requests.find((request) => request.method === 'DELETE')?.path).toBe('bank-accounts/4')
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.text()).toContain(i18n.global.t('account.bank.empty'))
  })

  it("stays open with the API's message when the deletion is refused", async () => {
    const { wrapper } = await mountBank(() => ({
      status: 409,
      message: 'لا يمكن حذف حساب عليه طلب سحب قائم.',
    }))

    await pressDelete(wrapper)
    dialogButton('نعم، احذف الحساب')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe(
      'لا يمكن حذف حساب عليه طلب سحب قائم.',
    )
    expect(wrapper.text()).toContain('فهد العتيبي')
  })
})
