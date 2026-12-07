import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'

import PageHero from '@/components/layout/PageHero.vue'
import { i18n } from '@/plugins/i18n'

const Page = defineComponent({ render: () => null })

/** A router on a fresh browser history entry, as when a link is opened in a new tab. */
async function routerAt(path: string) {
  window.history.replaceState(null, '', path)
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/orders', name: 'orders', component: Page },
      { path: '/orders/:id', name: 'order', component: Page },
    ],
  })
  await router.replace(path)
  return router
}

function mountHero(router: Awaited<ReturnType<typeof routerAt>>) {
  return mount(PageHero, {
    props: {
      title: 'تفاصيل الطلب',
      breadcrumbs: [
        { label: 'الرئيسية', to: { name: 'home' } },
        { label: 'الطلبات', to: { name: 'orders' } },
        { label: 'تفاصيل الطلب' },
      ],
    },
    global: { plugins: [router, i18n] },
  })
}

describe('page hero back button', () => {
  it('goes back to the page the trader came from', async () => {
    const router = await routerAt('/')
    await router.push('/orders/1')
    const back = vi.spyOn(router, 'back')

    await mountHero(router).get('button[aria-label="رجوع"]').trigger('click')

    expect(back).toHaveBeenCalledOnce()
  })

  it('goes to the page above in the trail when the page was opened directly', async () => {
    const router = await routerAt('/orders/1')
    const back = vi.spyOn(router, 'back')
    const push = vi.spyOn(router, 'push')

    await mountHero(router).get('button[aria-label="رجوع"]').trigger('click')

    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'orders' })
  })
})
