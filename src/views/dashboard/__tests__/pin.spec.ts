import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { useSupplierPin } from '@/components/dashboard/finance/useSupplierPin'
import { i18n } from '@/plugins/i18n'
import type { AvailabilityRequest } from '@/services/api/supplier/availability'
import { readLinkAccess, saveLinkAccess } from '@/services/api/supplier/links'
import type { SupplierRfq } from '@/services/api/supplier/rfqs'
import AvailabilityLinkView from '@/views/dashboard/AvailabilityLinkView.vue'
import DashboardPinView from '@/views/dashboard/DashboardPinView.vue'
import QuoteOfferView from '@/views/dashboard/quotes/QuoteOfferView.vue'

const Page = defineComponent({ render: () => null })
const App = defineComponent({ render: () => h(RouterView) })
const mounted: VueWrapper[] = []
const TOKEN = 'a'.repeat(64)
const FAR = '2099-01-01T00:00:00.000000Z'

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  sessionStorage.clear()
  document.body.innerHTML = ''
  useSupplierPin().markUnlocked()
})

const pinRequired = (pinSet: boolean): FakeReply => ({
  status: 401,
  message: 'أدخل الرمز المرسل إلى جوالك لفتح الطلب.',
  data: { code: 'pin_required', pin_set: pinSet, pin_length: 4 },
})

function availability(overrides: Partial<AvailabilityRequest> = {}): AvailabilityRequest {
  return {
    id: 9,
    number: '7KQ2M9XH4P',
    status: 'awaiting_reply',
    status_label: 'بانتظار رد المورد',
    response_deadline_at: FAR,
    replied_at: null,
    payment_deadline_at: null,
    can_reply: true,
    items_count: 2,
    created_at: '2026-12-01T08:00:00.000000Z',
    total: '530.00',
    items: [
      {
        id: 21,
        part: {
          id: 12,
          number: '81110-06A40',
          name: 'فانوس كامري',
          type: 'original',
          type_label: 'أصلي',
          brand: 'تويوتا',
          brand_logo: null,
          origin: 'اليابان',
        },
        quantity: 2,
        unit_price: '225.00',
        line_total: '450.00',
        status: 'awaiting',
        status_label: 'بانتظار الرد',
      },
      {
        id: 22,
        part: {
          id: 13,
          number: '04465-33450',
          name: 'فحمات فرامل',
          type: null,
          type_label: null,
          brand: null,
          brand_logo: null,
          origin: null,
        },
        quantity: 1,
        unit_price: '80.00',
        line_total: '80.00',
        status: 'awaiting',
        status_label: 'بانتظار الرد',
      },
    ],
    ...overrides,
  }
}

function rfq(): SupplierRfq {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'awaiting_reply',
    status_label: 'بانتظار ردك',
    withdrawn: false,
    items_count: 1,
    response_deadline_at: FAR,
    valid_until: FAR,
    quoted_at: null,
    can_quote: true,
    can_withdraw: false,
    created_at: '2026-11-21T09:00:00.000000Z',
    offered_total: null,
    items: [
      {
        rfq_item_id: 71,
        part_number: '81110-06A40',
        part_name: 'فانوس كامري',
        quantity: 3,
        type: null,
        type_label: null,
        brand: null,
        brand_logo: null,
        origin: null,
      },
    ],
    offer: null,
  }
}

async function open(
  path: string,
  handler: (request: RecordedRequest) => FakeReply,
): Promise<{
  wrapper: VueWrapper
  requests: RecordedRequest[]
  router: ReturnType<typeof createRouter>
}> {
  const { requests } = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/pin', name: 'dashboard-pin', component: DashboardPinView },
      { path: '/dashboard/profile', name: 'dashboard-profile', component: Page },
      { path: '/dashboard/quotes', name: 'dashboard-quotes', component: Page },
      {
        path: '/availability/:token',
        name: 'supplier-availability-link',
        component: AvailabilityLinkView,
      },
      {
        path: '/rfq/:token',
        name: 'supplier-rfq-link',
        component: QuoteOfferView,
        props: (route) => ({ linkToken: String(route.params.token) }),
      },
    ],
  })
  await router.replace(path)
  const wrapper = mount(App, { global: { plugins: [router, i18n] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, requests, router }
}

const calls = (requests: RecordedRequest[]) =>
  requests.map((request) => [request.method, request.path])

describe('WhatsApp link pages', () => {
  it('opens an RFQ link with the PIN, then shows the request with the link token', async () => {
    const { wrapper, requests } = await open(`/rfq/${TOKEN}`, (request) => {
      if (request.path.endsWith('/verify')) {
        return { data: { access_token: 'access-1', expires_at: FAR } }
      }
      return request.headers.get('X-Rfq-Token') === 'access-1' ? { data: rfq() } : pinRequired(true)
    })

    expect(wrapper.find('h1').text()).toBe('يرجي ادخال كود PIN للدخول')
    await wrapper.find('input').setValue('1234')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(calls(requests)).toEqual([
      ['GET', `rfq-links/${TOKEN}`],
      ['POST', `rfq-links/${TOKEN}/verify`],
      ['GET', `rfq-links/${TOKEN}`],
    ])
    expect(requests[1]?.body).toEqual({ pin: '1234' })
    expect(requests.every((request) => !request.headers.has('Authorization'))).toBe(true)
    expect(readLinkAccess({ kind: 'rfq', token: TOKEN })?.access_token).toBe('access-1')
    expect(wrapper.text()).toContain('فانوس كامري')
    // No dashboard session goes with a link: no «رجوع».
    expect(wrapper.text()).not.toContain('رجوع')
  })

  it('sends the SMS code to a supplier without a PIN, then saves the PIN it picks', async () => {
    const { wrapper, requests } = await open(`/availability/${TOKEN}`, (request) => {
      if (request.path.endsWith('/pin')) {
        return { data: { masked_identifier: '+966******000', code_length: 4, pin_set: false } }
      }
      if (request.path.endsWith('/verify')) {
        return { data: { access_token: 'access-2', expires_at: FAR } }
      }
      return request.headers.get('X-Availability-Token') === 'access-2'
        ? { data: availability() }
        : pinRequired(false)
    })

    expect(requests.at(-1)).toMatchObject({ method: 'POST', path: `availability/${TOKEN}/pin` })
    expect(wrapper.find('h1').text()).toBe('اختر رمز PIN للدخول')
    const [codeBox, pinBox] = wrapper.findAll('input').filter((_, index) => index % 4 === 0)
    await codeBox!.setValue('1234')
    await pinBox!.setValue('2846')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(requests.at(-2)).toMatchObject({
      method: 'POST',
      path: `availability/${TOKEN}/verify`,
      body: { code: '1234', new_pin: '2846' },
    })
    expect(requests.at(-1)).toMatchObject({ method: 'GET', path: `availability/${TOKEN}` })
    expect(wrapper.text()).toContain('فحمات فرامل')
  })

  it('asks the code step when the server does not say whether a PIN is set', async () => {
    const withoutPin = await open(`/rfq/${TOKEN}`, (request) =>
      request.path.endsWith('/pin')
        ? { data: { masked_identifier: '+966******000', code_length: 4, pin_set: false } }
        : { status: 401, message: 'أدخل رمز PIN.', data: { code: 'pin_required', pin_length: 4 } },
    )
    expect(withoutPin.requests.at(-1)).toMatchObject({ method: 'POST', path: `rfq-links/${TOKEN}/pin` })
    expect(withoutPin.wrapper.find('h1').text()).toBe('اختر رمز PIN للدخول')

    const withPin = await open(`/rfq/${TOKEN}`, (request) =>
      request.path.endsWith('/pin')
        ? { status: 409, message: 'لديك رمز PIN.', data: { code: 'pin_already_set' } }
        : { status: 401, message: 'أدخل رمز PIN.', data: { code: 'pin_required', pin_length: 4 } },
    )
    expect(withPin.wrapper.find('h1').text()).toBe('يرجي ادخال كود PIN للدخول')
    expect(withPin.wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('shows a request that closed before the code step on its own, with no form', async () => {
    const { wrapper } = await open(`/availability/${TOKEN}`, (request) =>
      request.path.endsWith('/pin')
        ? { status: 410, message: 'هذا الطلب لم يعد بانتظار ردك.', data: { code: 'closed' } }
        : pinRequired(false),
    )
    expect(wrapper.find('h1').text()).toBe('لا يمكن فتح هذا الرابط')
    expect(wrapper.find('[role="alert"]').text()).toBe('هذا الطلب لم يعد بانتظار ردك.')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('says the PIN is wrong, and shows the locked state once the links lock', async () => {
    let tries = 0
    const { wrapper } = await open(`/rfq/${TOKEN}`, (request) => {
      if (!request.path.endsWith('/verify')) {
        return pinRequired(true)
      }
      tries += 1
      return tries === 1
        ? { status: 400, message: 'رمز التحقق غير صحيح أو منتهي الصلاحية' }
        : {
            status: 423,
            message: 'الرابط مقفول بعد محاولات خاطئة كثيرة، رد من حسابك.',
            data: { code: 'link_locked' },
          }
    })

    await wrapper.find('input').setValue('0000')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('رمز PIN غير صحيح')

    await wrapper.find('input').setValue('1111')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('تم قفل روابط واتساب')
    expect(wrapper.find('form').exists()).toBe(false)
    // The profile's PIN card says so too.
    expect(useSupplierPin().linksLocked.value).toBe(true)
  })

  it('shows why a closed or unknown link will not open, and asks for nothing', async () => {
    const closed = await open(`/rfq/${TOKEN}`, () => ({
      status: 410,
      message: 'هذا الطلب مغلق.',
      data: { code: 'rfq_closed' },
    }))
    expect(closed.wrapper.find('h1').text()).toBe('لا يمكن فتح هذا الرابط')
    expect(closed.wrapper.find('[role="alert"]').text()).toBe('هذا الطلب مغلق.')
    expect(closed.wrapper.find('form').exists()).toBe(false)

    const missing = await open('/dashboard/pin', () => pinRequired(true))
    expect(missing.requests).toHaveLength(0)
    expect(missing.wrapper.find('[role="alert"]').text()).toBe(
      'الرابط غير صالح، افتحه من رسالة واتساب مرة أخرى',
    )

    // The stored language is applied after the first render: the reason follows it.
    i18n.global.locale.value = 'en'
    await flushPromises()
    expect(missing.wrapper.find('[role="alert"]').text()).toBe(
      'This link is not valid; open it again from the WhatsApp message',
    )
    i18n.global.locale.value = 'ar'
  })

  it('sends the PIN screen of a link on to its page', async () => {
    const { router } = await open(`/dashboard/pin?link=availability&token=${TOKEN}`, () =>
      pinRequired(true),
    )
    expect(router.currentRoute.value.path).toBe(`/availability/${TOKEN}`)
  })

  it('answers every part of an availability request with the link token', async () => {
    saveLinkAccess({ kind: 'availability', token: TOKEN }, { access_token: 'access-3', expires_at: FAR })
    const { wrapper, requests } = await open(`/availability/${TOKEN}`, (request) =>
      request.path.endsWith('/reply')
        ? {
            message: 'سُجّل ردك على الطلب. شكرًا لك.',
            data: availability({ status: 'replied', status_label: 'تم الرد', can_reply: false }),
          }
        : { data: availability() },
    )

    const switches = wrapper.findAll('[role="switch"]')
    expect(switches).toHaveLength(2)
    expect(switches.every((toggle) => toggle.attributes('aria-checked') === 'true')).toBe(true)
    await switches[1]!.trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(requests.at(-1)).toMatchObject({
      method: 'POST',
      path: `availability/${TOKEN}/reply`,
      body: {
        items: [
          { id: 21, available: true },
          { id: 22, available: false },
        ],
      },
    })
    expect(requests.at(-1)?.headers.get('X-Availability-Token')).toBe('access-3')
    expect(requests.at(-1)?.headers.has('Authorization')).toBe(false)
    expect(document.body.textContent).toContain('سُجّل ردك على الطلب. شكرًا لك.')
    // Answered: the switches give way to each part's state, and the button goes.
    expect(wrapper.findAll('[role="switch"]')).toHaveLength(0)
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false)
  })

  it("shows each part's attributes and line, and the order's total, on the link page", async () => {
    saveLinkAccess(
      { kind: 'availability', token: TOKEN },
      { access_token: 'access-4', expires_at: FAR },
    )
    const { wrapper } = await open(`/availability/${TOKEN}`, () => ({ data: availability() }))

    const [lamp, pads] = wrapper
      .get('form')
      .findAll('li')
      .map((row) => row.text())
    expect(lamp).toContain('فانوس كامري')
    expect(lamp).toContain('أصلي')
    expect(lamp).toContain('اليابان')
    expect(lamp).toContain('تويوتا')
    expect(lamp).toContain('2 قطع')
    expect(lamp).toContain('450.00')
    // A part the catalogue does not classify: no tags, its price all the same.
    expect(pads).not.toContain('أصلي')
    expect(pads).toContain('80.00')
    const total = wrapper
      .get('form')
      .findAll('p')
      .find((line) => line.text().includes('الاجمالي:'))
    expect(total?.text()).toContain('530')
  })

  it('reads the request again in a new language, keeping the answers not sent yet', async () => {
    saveLinkAccess(
      { kind: 'availability', token: TOKEN },
      { access_token: 'access-5', expires_at: FAR },
    )
    const [lamp, pads] = availability().items
    const english = availability({
      items: [
        { ...lamp!, part: { ...lamp!.part, name: 'Camry headlight', origin: 'Japan' } },
        pads!,
      ],
    })
    const { wrapper, requests } = await open(`/availability/${TOKEN}`, (request) => ({
      data: request.headers.get('Accept-Language') === 'en' ? english : availability(),
    }))
    await wrapper.findAll('[role="switch"]')[1]!.trigger('click')

    i18n.global.locale.value = 'en'
    await flushPromises()
    try {
      expect(
        requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
      ).toEqual([
        [`availability/${TOKEN}`, 'ar'],
        [`availability/${TOKEN}`, 'en'],
      ])
      const [row] = wrapper
        .get('form')
        .findAll('li')
        .map((line) => line.text())
      expect(row).toContain('Camry headlight')
      expect(row).toContain('Japan')
      expect(
        wrapper.findAll('[role="switch"]').map((toggle) => toggle.attributes('aria-checked')),
      ).toEqual(['true', 'false'])
    } finally {
      i18n.global.locale.value = 'ar'
      await flushPromises()
    }
  })

  it('asks for the PIN again once the link token lapses', async () => {
    saveLinkAccess({ kind: 'availability', token: TOKEN }, { access_token: 'old', expires_at: FAR })
    const { wrapper } = await open(`/availability/${TOKEN}`, () => pinRequired(true))

    expect(wrapper.find('h1').text()).toBe('يرجي ادخال كود PIN للدخول')
    expect(readLinkAccess({ kind: 'availability', token: TOKEN })).toBeNull()
  })
})
