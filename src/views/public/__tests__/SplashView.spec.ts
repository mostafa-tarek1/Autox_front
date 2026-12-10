import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { i18n } from '@/plugins/i18n'
import SplashView from '@/views/public/SplashView.vue'

afterEach(() => {
  vi.useRealTimers()
})

describe('the splash page', () => {
  it("draws the brand X at the bottom corner, as the design's frame does", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/splash', component: SplashView },
        { path: '/landing', name: 'landing', component: defineComponent({ render: () => null }) },
      ],
    })
    await router.replace('/splash')
    vi.useFakeTimers()
    const wrapper = mount(SplashView, { global: { plugins: [router, i18n] } })

    const pattern = wrapper.findComponent({ name: 'XPattern' })
    expect(pattern.exists()).toBe(true)
    expect(pattern.classes()).toEqual(
      expect.arrayContaining(['absolute', 'bottom-0', '-z-10', 'text-accent']),
    )
    expect(pattern.attributes('aria-hidden')).toBe('true')
    wrapper.unmount()
  })
})
