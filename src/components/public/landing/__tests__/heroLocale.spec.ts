import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import LandingHero from '@/components/public/landing/LandingHero.vue'
import { i18n } from '@/plugins/i18n'

afterEach(() => {
  i18n.global.locale.value = 'ar'
})

describe('the landing hero in Urdu', () => {
  it('keeps the admin-edited badge and title in Arabic (C-288), the buttons in Urdu', async () => {
    useFakeApi(() => ({ status: 404 }))
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:any(.*)*', component: defineComponent({ render: () => null }) }],
    })
    i18n.global.locale.value = 'ur'
    const wrapper = mount(LandingHero, { global: { plugins: [router, i18n] } })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('كل قطع الغيار التي تحتاجها، في مكان واحد.')
    expect(wrapper.text()).toContain('منصتك لقطع غيار السيارات بالجملة')
    expect(wrapper.text()).toContain('تاجر اکاؤنٹ بنائیں')
    wrapper.unmount()
  })
})

describe('the landing hero buttons', () => {
  it('sends a supplier to «تواصل معنا»: the admin creates supplier accounts (C-03)', async () => {
    useFakeApi(() => ({ status: 404 }))
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:any(.*)*', component: defineComponent({ render: () => null }) }],
    })
    const wrapper = mount(LandingHero, { global: { plugins: [router, i18n] } })
    await flushPromises()

    const links = wrapper.findAll('a').map((link) => [link.text(), link.attributes('href')])
    expect(links).toEqual([
      ['انشاء حساب تاجر', '/register'],
      ['انشاء حساب مورد', '/contact'],
    ])
    wrapper.unmount()
  })
})
