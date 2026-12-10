import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { paymentOf } from '@/__tests__/support/payments'
import { i18n } from '@/plugins/i18n'
import BankTransferView from '@/views/shop/BankTransferView.vue'

const Page = defineComponent({ render: () => null })

describe('bank transfer page without the bank account', () => {
  it('says the account details are not available instead of a blank page', async () => {
    useFakeApi(() => ({
      data: {
        ...paymentOf({
          method: 'bank_transfer',
          status: 'awaiting_receipt',
          hold_expires_at: null,
          receipts: [],
        }),
        bank: null,
      },
    }))
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: Page },
        { path: '/orders', name: 'orders', component: Page },
        { path: '/checkout/payment', name: 'checkout-payment', component: Page },
        {
          path: '/checkout/payment/bank-transfer',
          name: 'checkout-bank-transfer',
          component: Page,
        },
        { path: '/payments/:reference', name: 'payment-result', component: Page },
      ],
    })
    await router.replace('/checkout/payment/bank-transfer?payment=6HT3Q8WKDN')
    const wrapper = mount(BankTransferView, { global: { plugins: [router, i18n, createPinia()] } })
    await flushPromises()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'بيانات الحساب البنكي غير متاحة حاليًا. حاول لاحقًا أو اختر طريقة دفع أخرى.',
    )
    wrapper.unmount()
  })
})
