import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import WalletWithdrawView from '@/views/account/WalletWithdrawView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

async function mountWithdraw(minimum: string) {
  const server = useFakeApi((request) => {
    if (request.path.startsWith('wallet?')) {
      return { data: { balance: '5000.00', reserved: '0.00', entries: [], meta: {} } }
    }
    if (request.path === 'bank-accounts') {
      return {
        data: {
          bank_accounts: [
            {
              id: 3,
              bank_name: 'الراجحي',
              iban: 'SA0380000000608010167519',
              iban_masked: 'SA03 **** 7519',
              status: 'approved',
              status_label: 'معتمد',
              is_default: true,
            },
          ],
          max: 5,
        },
      }
    }
    if (request.path === 'withdrawals/payout-account') {
      return { data: { payout_account: null, min_withdrawal: minimum } }
    }
    return { status: 404 }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/wallet', name: 'wallet', component: Page },
      { path: '/wallet/withdraw', name: 'wallet-withdraw', component: WalletWithdrawView },
      { path: '/account/bank', name: 'account-bank', component: Page },
    ],
  })
  await router.replace('/wallet/withdraw')
  const wrapper = mount(WalletWithdrawView, {
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

async function submitAmount(wrapper: VueWrapper, value: string) {
  await wrapper.get('input[inputmode="decimal"]').setValue(value)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('«طلب سحب من المحفظة»', () => {
  it('names the smallest amount the server takes, written as the page writes money', async () => {
    const { wrapper, requests } = await mountWithdraw('1000.00')

    await submitAmount(wrapper, '500')

    expect(wrapper.text()).toContain('أقل مبلغ للسحب 1,000 ريال')
    expect(wrapper.text()).not.toContain('أدخل مبلغا أكبر من صفر')
    expect(requests.some((request) => request.path === 'withdrawals/code')).toBe(false)
  })

  it('keeps «greater than zero» for a zero amount', async () => {
    const { wrapper } = await mountWithdraw('100.00')

    await submitAmount(wrapper, '0')

    expect(wrapper.text()).toContain('أدخل مبلغا أكبر من صفر')
    expect(wrapper.text()).not.toContain('أقل مبلغ للسحب')
  })

  it('says the balance is short once the amount is above the minimum', async () => {
    const { wrapper } = await mountWithdraw('100.00')

    await submitAmount(wrapper, '6000')

    expect(wrapper.text()).toContain(i18n.global.t('wallet.withdrawForm.amountTooHigh'))
  })
})
