import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { SupplierTerms } from '@/services/api/supplier/terms'
import { termsBody } from '@/services/api/supplier/terms'
import DashboardTermsView from '@/views/dashboard/DashboardTermsView.vue'

const mounted: VueWrapper[] = []

function terms(version: number, accepted = false): SupplierTerms {
  return {
    version,
    published_at: '2026-12-01T09:00:00.000000Z',
    body: `البند الأول للإصدار ${version}\nالبند الثاني`,
    body_ar: `البند الأول للإصدار ${version}\nالبند الثاني`,
    body_en: `First clause of version ${version}`,
    body_ur: null,
    accepted,
  }
}

async function mountTerms(handler: (request: RecordedRequest) => FakeReply) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const wrapper = mount(DashboardTermsView, { global: { plugins: [i18n, createPinia()] } })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper }
}

function acceptButton(wrapper: VueWrapper) {
  return wrapper.findAll('button').find((button) => button.text() === 'أوافق على الشروط والأحكام')
}

afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('supplier terms', () => {
  it('shows the published version, its date and its text as written', async () => {
    const { requests } = await mountTerms(() => ({ data: terms(3) }))

    expect(requests[0]!.path).toBe('supplier/terms')
    expect(requests[0]!.headers.get('Authorization')).toBe('Bearer supplier-token')
    const text = mounted[0]!.text()
    expect(text).toContain('شروط وأحكام المورد · الإصدار 3')
    expect(text).toContain('تاريخ النشر 01/12/2026')
    expect(text).toContain('صدر إصدار جديد من الشروط')
    expect(mounted[0]!.get('article').element.textContent).toBe(
      'البند الأول للإصدار 3\nالبند الثاني',
    )
  })

  it('accepts the version shown', async () => {
    const { requests, wrapper } = await mountTerms((request) =>
      request.method === 'POST' ? { data: [] } : { data: terms(3) },
    )

    await acceptButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(requests[1]!.path).toBe('supplier/terms/accept')
    expect(requests[1]!.body).toEqual({ version: 3 })
    expect(wrapper.text()).toContain('وافقت على هذا الإصدار')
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
    expect(acceptButton(wrapper)).toBeDefined()
  })

  it('says why the terms cannot be read (none published yet)', async () => {
    const { wrapper } = await mountTerms(() => ({
      status: 404,
      message: 'لم تُنشر الشروط بعد.',
    }))

    expect(wrapper.get('[role="alert"]').text()).toContain('لم تُنشر الشروط بعد.')
  })

  it('shows the text in the UI language, Urdu falling back to the binding Arabic', () => {
    expect(termsBody(terms(3), 'en')).toBe('First clause of version 3')
    expect(termsBody(terms(3), 'ur')).toBe('البند الأول للإصدار 3\nالبند الثاني')
    expect(termsBody({ ...terms(3), body_ur: 'پہلی شق' }, 'ur')).toBe('پہلی شق')
  })
})
