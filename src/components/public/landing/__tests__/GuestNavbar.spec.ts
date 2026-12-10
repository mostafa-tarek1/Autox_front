import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import GuestNavbar from '@/components/public/landing/GuestNavbar.vue'
import { i18n } from '@/plugins/i18n'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

async function mountNavbar(path: string, activeSection: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/landing', name: 'landing', component: Page },
      { path: '/contact', name: 'contact', component: Page },
      { path: '/login', name: 'login', component: Page },
    ],
  })
  await router.replace(path)
  const wrapper = mount(GuestNavbar, {
    props: { activeSection },
    global: { plugins: [router, i18n] },
  })
  mounted.push(wrapper)
  return { router, wrapper }
}

describe('the guest header', () => {
  it('keeps in-page anchors on the landing page, marking the section in view', async () => {
    const { wrapper } = await mountNavbar('/landing', 'about')

    const links = wrapper.findAll('nav a')
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '#top',
      '#about',
      '#features',
      '#testimonials',
    ])
    expect(links.map((link) => link.attributes('aria-current'))).toEqual([
      undefined,
      'true',
      undefined,
      undefined,
    ])
  })

  it('opens the landing page at the section from the other public pages', async () => {
    const { router, wrapper } = await mountNavbar('/contact', '')

    const links = wrapper.findAll('nav a')
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '/landing#top',
      '/landing#about',
      '/landing#features',
      '/landing#testimonials',
    ])
    expect(wrapper.findAll('[aria-current]')).toEqual([])

    await links[2]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/landing#features')
  })
})
