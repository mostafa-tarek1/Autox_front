import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import LandingAbout from '@/components/public/landing/LandingAbout.vue'
import LandingFeatures from '@/components/public/landing/LandingFeatures.vue'
import LandingHero from '@/components/public/landing/LandingHero.vue'
import LandingTestimonials from '@/components/public/landing/LandingTestimonials.vue'
import { i18n } from '@/plugins/i18n'
import type { LandingSections } from '@/services/api/landing'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.useRealTimers()
})

const t = i18n.global.t

const sections: LandingSections = {
  hero: {
    slogan: 'شارة المدير',
    title_primary: 'كل القطع',
    title_highlight: '',
    title_accent: 'في مكان واحد',
    subtitle: '<p>غير مرسوم</p>',
    button_text: 'تواصل معنا',
    button_link: null,
    hero_image: 'https://example.com/hero.webp',
  },
  about: {
    about_us: {
      title: 'عنوان من نحن',
      description: '<p>منصة <strong>رقمية</strong></p><script>steal()</script>',
      image: null,
    },
    stats: [
      { value: '+60.000', label: 'قطعة' },
      { value: '15', label: 'قسم' },
    ],
  },
  why_choose_us: {
    subtitle: 'المميزات',
    title: 'لماذا نحن',
    cards: [
      { title: 'بحث', description: '<p>ابحث <em>بسهولة</em></p>' },
      { title: 'موردون', description: '<p>شبكة</p>' },
    ],
  },
  testimonials: {
    subtitle: 'التقييمات',
    title: 'آراء العملاء',
    items: [
      { quote: 'رائعة', name: 'عميل أول', role: 'تاجر' },
      { quote: 'مفيدة', name: 'عميل ثان', role: null },
      { quote: '', name: 'فارغ', role: null },
    ],
  },
}

async function mountSection(
  component: typeof LandingHero,
  handler: (request: RecordedRequest) => FakeReply = (request) => ({
    data: sections[request.path.replace('structures/', '') as keyof LandingSections],
  }),
) {
  const server = useFakeApi(handler)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:any(.*)*', component: defineComponent({ render: () => null }) }],
  })
  const wrapper = mount(component, { global: { plugins: [router, i18n] } })
  mounted.push(wrapper)
  const firstRender = wrapper.text()
  await flushPromises()
  return { ...server, wrapper, firstRender }
}

describe('the landing sections', () => {
  it("shows the design's hero first, then the admin's badge, title and picture", async () => {
    const { wrapper, firstRender, requests } = await mountSection(LandingHero)

    expect(firstRender).toContain(t('public.landing.hero.title'))
    expect(requests.map((request) => request.path)).toEqual(['structures/hero'])
    expect(wrapper.get('h1').text()).toBe('كل القطع في مكان واحد')
    expect(wrapper.text()).toContain('شارة المدير')
    expect(wrapper.text()).not.toContain('غير مرسوم')
    expect(wrapper.get('img').attributes('src')).toBe('https://example.com/hero.webp')
  })

  it("draws «من نحن» from the admin's HTML and figures, keeping the bundled photo", async () => {
    const { wrapper } = await mountSection(LandingAbout)

    expect(wrapper.get('h2').text()).toBe('عنوان من نحن')
    expect(wrapper.get('header strong').text()).toBe('رقمية')
    expect(wrapper.html()).not.toContain('script')
    expect(wrapper.get('img').attributes('src')).not.toContain('example.com')
    expect(wrapper.findAll('dd').map((value) => value.text())).toEqual(['+60.000', '15'])
    expect(wrapper.findAll('dt').map((label) => label.text())).toEqual(['قطعة', 'قسم'])
  })

  it("keeps the design's copy when the section is not saved", async () => {
    const { wrapper } = await mountSection(LandingAbout, () => ({ status: 404 }))

    expect(wrapper.get('h2').text()).toBe(t('public.landing.about.title'))
    expect(wrapper.text()).toContain(t('public.landing.about.description'))
    expect(wrapper.findAll('dd')).toHaveLength(4)
  })

  it("lists the admin's cards with the design's icons in order", async () => {
    const { wrapper } = await mountSection(LandingFeatures)

    expect(wrapper.get('h2').text()).toBe('لماذا نحن')
    expect(wrapper.findAll('li h3').map((title) => title.text())).toEqual(['بحث', 'موردون'])
    expect(wrapper.get('li em').text()).toBe('بسهولة')
    expect(wrapper.findAll('li svg')).toHaveLength(2)
  })

  it('shows the reviews with a quote and a name, the role only when there is one', async () => {
    const { wrapper, firstRender } = await mountSection(LandingTestimonials)

    expect(firstRender).toContain(t('public.landing.testimonials.title'))
    expect(wrapper.get('h2').text()).toBe('آراء العملاء')
    // One review a page on a phone (jsdom has no desktop media query); the empty one is left out.
    expect(wrapper.text()).toContain('1/2')
    expect(wrapper.get('figcaption').text()).toContain('تاجر')

    await wrapper.findAll('button').at(-1)!.trigger('click')

    expect(wrapper.get('blockquote').text()).toBe('«مفيدة»')
    expect(wrapper.get('figcaption').findAll('span')).toHaveLength(1)
  })

  it('turns the reviews every 6 seconds, but not while the pointer is on them', async () => {
    vi.useFakeTimers()
    const { wrapper } = await mountSection(LandingTestimonials)
    const pager = () => wrapper.get('span[dir="ltr"]').text()

    expect(pager()).toBe('1/2')
    await vi.advanceTimersByTimeAsync(5999)
    expect(pager()).toBe('1/2')
    await vi.advanceTimersByTimeAsync(1)
    expect(pager()).toBe('2/2')

    const carousel = wrapper.get('ul').element.parentElement!
    carousel.dispatchEvent(new MouseEvent('mouseenter'))
    await vi.advanceTimersByTimeAsync(12000)
    expect(pager()).toBe('2/2')

    carousel.dispatchEvent(new MouseEvent('mouseleave'))
    await vi.advanceTimersByTimeAsync(6000)
    expect(pager()).toBe('1/2')
  })
})
