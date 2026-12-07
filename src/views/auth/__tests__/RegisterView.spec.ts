import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { i18n } from '@/plugins/i18n'
import RegisterView from '@/views/auth/RegisterView.vue'

const Page = defineComponent({ render: () => null })

async function mountRegister(resubmit: boolean) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: Page },
      { path: '/register', name: 'register', component: Page },
      { path: '/account-rejected', name: 'account-rejected', component: Page },
      { path: '/pending-approval', name: 'pending-approval', component: Page },
    ],
  })
  await router.replace('/register')
  return mount(RegisterView, { props: { resubmit }, global: { plugins: [router, i18n] } })
}

describe('register sign-in line', () => {
  it('sends a trader who already has an account to sign in', async () => {
    const page = await mountRegister(false)
    const link = page.findAll('a').find((anchor) => anchor.text() === 'تسجيل الدخول')

    expect(page.text()).toContain('هل لديك حساب؟')
    expect(link?.attributes('href')).toBe('/login')
  })

  it('leaves it out when a rejected trader resubmits', async () => {
    expect((await mountRegister(true)).text()).not.toContain('هل لديك حساب؟')
  })
})
