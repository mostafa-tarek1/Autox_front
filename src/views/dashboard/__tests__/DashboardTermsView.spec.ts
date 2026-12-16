import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { termsBlocks, type SupplierTerms } from '@/services/api/supplier/terms'
import DashboardTermsView from '@/views/dashboard/DashboardTermsView.vue'

const mounted: VueWrapper[] = []

function terms(version: number, overrides: Partial<SupplierTerms> = {}): SupplierTerms {
  const arabic = [
    {
      title: 'مقدمة',
      description: `<p>مرحبًا بك في <strong>Parts X</strong>، الإصدار ${version}.</p>`,
    },
    {
      title: 'التزامات المورد',
      description:
        '<ul><li>تحديث الأسعار.</li><li>الرد خلال المهلة.</li></ul><script>alert(1)</script>',
    },
  ]
  return {
    version,
    published_at: '2026-12-01T09:00:00.000000Z',
    blocks: arabic,
    blocks_ar: arabic,
    blocks_en: [{ title: 'Introduction', description: `<p>Version ${version}.</p>` }],
    blocks_ur: null,
    accepted: false,
    accepted_version: 2,
    accepted_at: '2026-10-03T11:20:00.000000Z',
    ...overrides,
  }
}

const Page = defineComponent({ render: () => null })

async function mountTerms(
  handler: (request: RecordedRequest) => FakeReply,
  at = '/dashboard/terms',
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard/terms', component: Page },
      { path: '/dashboard/products', component: Page },
    ],
  })
  await router.push(at)
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const wrapper = mount(DashboardTermsView, {
    global: { plugins: [router, i18n, createPinia()] },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

function acceptButton(wrapper: VueWrapper) {
  return wrapper.findAll('button').find((button) => button.text() === 'أوافق على الشروط والأحكام')
}

afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('supplier terms', () => {
  it('shows the published version, its date and its blocks as numbered sections', async () => {
    const { requests, wrapper } = await mountTerms(() => ({ data: terms(3) }))

    expect(requests[0]!.path).toBe('supplier/terms')
    expect(requests[0]!.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(wrapper.text()).toContain('شروط وأحكام المورد · الإصدار 3')
    expect(wrapper.text()).toContain('تاريخ النشر 01/12/2026')
    expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual([
      '1. مقدمة',
      '2. التزامات المورد',
    ])
    expect(wrapper.findAll('article h2').map((title) => title.text())).toEqual([
      '1. مقدمة',
      '2. التزامات المورد',
    ])
    expect(wrapper.get('article strong').text()).toBe('Parts X')
    expect(wrapper.findAll('article ul li').map((item) => item.text())).toEqual([
      'تحديث الأسعار.',
      'الرد خلال المهلة.',
    ])
    expect(wrapper.find('article script').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('alert(1)')
  })

  it('says a new version came out to a supplier who accepted an older one, and when', async () => {
    const { wrapper } = await mountTerms(() => ({ data: terms(3) }))

    expect(wrapper.text()).toContain('صدر إصدار جديد من الشروط')
    expect(wrapper.text()).toContain('وافقت على الإصدار 2 بتاريخ 03/10/2026')
    expect(acceptButton(wrapper)).toBeDefined()
  })

  it('asks a supplier who never accepted the terms without calling them new', async () => {
    const { wrapper } = await mountTerms(() => ({
      data: terms(1, { accepted_version: null, accepted_at: null }),
    }))

    expect(wrapper.text()).not.toContain('صدر إصدار جديد')
    expect(wrapper.text()).toContain('وافق على الشروط والأحكام لتتمكن من استخدام لوحة المورد')
    expect(acceptButton(wrapper)).toBeDefined()
  })

  it('opens the page the supplier came for once the terms are accepted', async () => {
    const { wrapper, router } = await mountTerms(
      (request) => (request.method === 'POST' ? { data: [] } : { data: terms(3) }),
      '/dashboard/terms?redirect=/dashboard/products',
    )

    expect(router.currentRoute.value.path).toBe('/dashboard/terms')
    await acceptButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/dashboard/products')
  })

  it('says when the current version was accepted', async () => {
    const { wrapper } = await mountTerms(() => ({
      data: terms(3, { accepted: true, accepted_version: 3, accepted_at: '2026-12-02T08:00:00Z' }),
    }))

    expect(wrapper.text()).toContain('وافقت على هذا الإصدار')
    expect(wrapper.text()).toContain('تاريخ الموافقة 02/12/2026')
    expect(wrapper.text()).not.toContain('صدر إصدار جديد')
    expect(acceptButton(wrapper)).toBeUndefined()
  })

  it('accepts the version shown', async () => {
    const { requests, wrapper, router } = await mountTerms((request) =>
      request.method === 'POST' ? { data: [] } : { data: terms(3) },
    )

    await acceptButton(wrapper)!.trigger('click')
    await flushPromises()

    // Opened from the menu: it stays on the terms.
    expect(router.currentRoute.value.path).toBe('/dashboard/terms')
    expect(requests[1]!.path).toBe('supplier/terms/accept')
    expect(requests[1]!.body).toEqual({ version: 3 })
    expect(wrapper.text()).toContain('وافقت على هذا الإصدار')
    expect(wrapper.text()).toContain('تاريخ الموافقة')
    expect(wrapper.text()).not.toContain('صدر إصدار جديد')
    expect(acceptButton(wrapper)).toBeUndefined()
  })

  it('shows the newer version when one was published meanwhile', async () => {
    let published = 3
    const { requests, wrapper } = await mountTerms((request) => {
      if (request.method === 'POST') {
        published = 4
        return { status: 409, message: 'نُشرت نسخة أحدث.', data: { terms_version: 4 } }
      }
      return { data: terms(published) }
    })

    await acceptButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(requests.map((request) => request.method)).toEqual(['GET', 'POST', 'GET'])
    expect(wrapper.text()).toContain('شروط وأحكام المورد · الإصدار 4')
    expect(wrapper.text()).toContain('الإصدار 4.')
    expect(acceptButton(wrapper)).toBeDefined()
  })

  it('says why the terms cannot be read (none published yet)', async () => {
    const { wrapper } = await mountTerms(() => ({
      status: 404,
      message: 'لم تُنشر الشروط بعد.',
    }))

    expect(wrapper.get('[role="alert"]').text()).toContain('لم تُنشر الشروط بعد.')
  })

  it('shows the blocks in the UI language, Urdu falling back to the binding Arabic', () => {
    const urdu = [{ title: 'تعارف', description: '<p>پہلی شق</p>' }]

    expect(termsBlocks(terms(3), 'en')[0]!.title).toBe('Introduction')
    expect(termsBlocks(terms(3), 'ur')[0]!.title).toBe('مقدمة')
    expect(termsBlocks(terms(3, { blocks_ur: urdu }), 'ur')).toEqual(urdu)
  })
})
