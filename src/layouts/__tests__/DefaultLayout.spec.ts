import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, type Pinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { i18n } from '@/plugins/i18n'
import { useAuthStore } from '@/stores/auth'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

/** The layout's header only: the trader's navbar is stubbed (it reads the cart and the bell). */
async function mountLayout(path: string, signedIn = false) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/landing', name: 'landing', component: Page },
      { path: '/login', name: 'login', component: Page },
      {
        path: '/',
        component: DefaultLayout,
        children: [
          { path: 'contact', name: 'contact', component: Page, meta: { nav: 'contact' } },
          { path: 'terms', name: 'terms', component: Page },
          { path: 'orders', name: 'orders', component: Page, meta: { signedIn: 'trader' } },
        ],
      },
    ],
  })
  await router.replace(path)
  const pinia: Pinia = createPinia()
  const wrapper = mount(DefaultLayout, {
    global: {
      plugins: [router, i18n, pinia],
      stubs: {
        AppNavbar: true,
        AppFooter: true,
        SupportFab: true,
        AddedToCartToast: true,
        FeatureStrip: true,
      },
    },
  })
  mounted.push(wrapper)
  const guestFirst = wrapper.findComponent({ name: 'GuestNavbar' }).exists()
  if (signedIn) {
    // What the API plugin does once the app is mounted: picks up the stored session.
    useAuthStore(pinia).token = 'stored-token'
  }
  await flushPromises()
  return { wrapper, guestFirst }
}

describe('the site header', () => {
  it.each(['/contact', '/terms'])('gives a guest on %s the landing header', async (path) => {
    const { wrapper } = await mountLayout(path)

    expect(wrapper.findComponent({ name: 'AppNavbar' }).exists()).toBe(false)
    const header = wrapper.get('header')
    expect(header.text()).toContain('تسجيل الدخول')
    expect(header.text()).not.toContain('تسجيل الخروج')
    expect(header.find('a[href="/login"]').exists()).toBe(true)
    expect(header.findAll('nav a').map((link) => link.attributes('href'))).toEqual([
      '/landing#top',
      '/landing#about',
      '/landing#features',
      '/landing#testimonials',
    ])
    expect(header.findAll('[aria-current]')).toEqual([])
  })

  it("renders the guest header first, then the trader's once the session is read", async () => {
    const { wrapper, guestFirst } = await mountLayout('/contact', true)

    expect(guestFirst).toBe(true)
    expect(wrapper.findComponent({ name: 'GuestNavbar' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AppNavbar' }).exists()).toBe(true)
  })

  it("keeps the trader's header on the trader's own pages from the first render", async () => {
    const { wrapper, guestFirst } = await mountLayout('/orders')

    expect(guestFirst).toBe(false)
    expect(wrapper.findComponent({ name: 'AppNavbar' }).exists()).toBe(true)
  })
})
