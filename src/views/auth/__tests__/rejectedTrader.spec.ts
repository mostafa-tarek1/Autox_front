import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { resetPublicContacts } from '@/composables/usePublicContacts'
import type { TraderAccount } from '@/services/api/auth'
import { TOKEN_STORAGE_KEY, useAuthStore } from '@/stores/auth'
import AccountRejectedView from '@/views/auth/AccountRejectedView.vue'
import RegisterView from '@/views/auth/RegisterView.vue'

import {
  attach,
  formFields,
  inputLabelled,
  mountAt,
  pdf,
  rejectedAccount,
  unmountAll,
} from './authKit'

/** A signed-in trader whose `GET traders/me` is `account`; `resubmit` answers the resubmission. */
function useTraderServer(
  account: TraderAccount,
  resubmit?: (request: RecordedRequest) => FakeReply,
) {
  return useFakeApi((request) => {
    if (request.method === 'GET' && request.path === 'traders/me') {
      return { data: account }
    }
    if (request.method === 'GET' && request.path === 'structures/contact') {
      return { data: { form_title: 'تواصل معنا', phone: '+966 11 000 0000', whatsapp: '' } }
    }
    if (request.method === 'GET' && request.path === 'structures/footer') {
      return { data: { email: 'support@example.test', phone: '', whatsapp: '' } }
    }
    if (request.method === 'POST' && request.path === 'traders/me/resubmit' && resubmit) {
      return resubmit(request)
    }
    return { status: 404, message: 'غير موجود' }
  })
}

function mountResubmit() {
  return mountAt(RegisterView, '/account-rejected/resubmit', { resubmit: true })
}

async function send(wrapper: VueWrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-token')
  // The contacts are read once a visit: each test is a new visit.
  resetPublicContacts()
})
afterEach(unmountAll)

describe('rejected screen (spec 022)', () => {
  it("shows the admin's reason, the opened resubmission and the support contacts", async () => {
    useTraderServer(rejectedAccount())
    const { wrapper } = await mountAt(AccountRejectedView, '/account-rejected')

    expect(wrapper.text()).toContain('السجل التجاري غير واضح')
    const resubmit = wrapper.findAll('a').find((link) => link.text() === 'اعادة التقديم')
    expect(resubmit?.attributes('href')).toBe('/account-rejected/resubmit')
    expect(wrapper.find('a[href="tel:+966110000000"]').text()).toContain('+966 11 000 0000')
    expect(wrapper.find('a[href="mailto:support@example.test"]').exists()).toBe(true)
  })

  it("prefers the contact section's email to the footer's", async () => {
    useFakeApi((request) => {
      if (request.path === 'traders/me') {
        return { data: rejectedAccount() }
      }
      if (request.path === 'structures/contact') {
        return { data: { phone: '+966 11 000 0000', whatsapp: '', email: 'help@example.test' } }
      }
      if (request.path === 'structures/footer') {
        return { data: { email: 'support@example.test', phone: '', whatsapp: '' } }
      }
      return { status: 404, message: 'غير موجود' }
    })
    const { wrapper } = await mountAt(AccountRejectedView, '/account-rejected')

    expect(wrapper.find('a[href="mailto:help@example.test"]').exists()).toBe(true)
    expect(wrapper.find('a[href="mailto:support@example.test"]').exists()).toBe(false)
  })

  it('offers no resubmission until the admin opens it', async () => {
    useTraderServer(rejectedAccount({ can_resubmit: false }))
    const { wrapper } = await mountAt(AccountRejectedView, '/account-rejected')

    expect(wrapper.text()).toContain('السجل التجاري غير واضح')
    expect(wrapper.text()).not.toContain('اعادة التقديم')
  })

  it('sends a trader whose application went back under review to that screen', async () => {
    useTraderServer(rejectedAccount({ status: 'under_review', can_resubmit: false }))
    const { router } = await mountAt(AccountRejectedView, '/account-rejected')

    expect(router.currentRoute.value.name).toBe('pending-approval')
  })

  it('sends a visitor without a session to sign in', async () => {
    localStorage.clear()
    useTraderServer(rejectedAccount())
    const { router } = await mountAt(AccountRejectedView, '/account-rejected')

    expect(router.currentRoute.value.name).toBe('login')
  })
})

describe('resubmission (spec 022)', () => {
  it('prefills the application and sends it without the phone, with only the documents replaced', async () => {
    const { requests } = useTraderServer(rejectedAccount(), () => ({
      data: rejectedAccount({ status: 'under_review', can_resubmit: false }),
    }))
    const { wrapper, router, pinia } = await mountResubmit()

    expect(inputLabelled(wrapper, 'الاسم بالكامل').element.value).toBe('فهد العتيبي')
    expect(inputLabelled(wrapper, 'رقم السجل التجاري').element.value).toBe('1010123456')
    expect(wrapper.find('input[type="tel"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('مرفق سابقا')

    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('1010123457')
    await attach(wrapper.findAll<HTMLInputElement>('input[type="file"]')[0]!, pdf('new-cr.pdf'))
    await send(wrapper)

    const post = requests.find((request) => request.path === 'traders/me/resubmit')
    expect(formFields(post?.body)).toEqual({
      name: 'فهد العتيبي',
      email: 'fahad@example.test',
      organization_name: 'مؤسسة النور لقطع الغيار',
      unified_number: '7001234567',
      // Kept: a resubmission replaces the company details.
      national_address: 'RRRD2929، حي النخيل، الرياض',
      commercial_register: '1010123457',
      vat_number: '300000000000003',
      'documents[commercial_register]': 'new-cr.pdf',
    })
    expect(router.currentRoute.value.name).toBe('pending-approval')
    expect(useAuthStore(pinia).account?.status).toBe('under_review')
  })

  it('says why when the resubmission is closed, and sends nothing more', async () => {
    const { requests } = useTraderServer(rejectedAccount(), () => ({
      status: 403,
      message: 'لا يمكنك إعادة التقديم الآن. تواصل مع الدعم لأن طلبك رُفض.',
      data: { code: 'resubmission_closed' },
    }))
    const { wrapper, router } = await mountResubmit()

    await send(wrapper)
    await send(wrapper)

    expect(router.currentRoute.value.name).toBe('account-resubmit')
    expect(wrapper.text()).toContain('لا يمكنك إعادة التقديم الآن. تواصل مع الدعم لأن طلبك رُفض.')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
  })

  it('shows the documents the server says are missing', async () => {
    useTraderServer(rejectedAccount(), () => ({
      status: 422,
      message: 'المستندات المطلوبة ناقصة: اثبات العنوان الوطني.',
      data: { code: 'missing_documents' },
    }))
    const { wrapper } = await mountResubmit()

    await send(wrapper)

    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text())
    expect(alerts).toContain('المستندات المطلوبة ناقصة: اثبات العنوان الوطني.')
  })

  it('sends a trader who cannot resubmit back to the rejected screen', async () => {
    useTraderServer(rejectedAccount({ can_resubmit: false }))
    const { router } = await mountResubmit()

    expect(router.currentRoute.value.name).toBe('account-rejected')
  })
})

describe('registration of a rejected number (spec 022)', () => {
  it("shows the server's refusal and stays on the form", async () => {
    localStorage.clear()
    useFakeApi(() => ({ status: 409, message: 'تواصل مع الدعم لأن طلبك رُفض.' }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await inputLabelled(wrapper, 'الاسم بالكامل').setValue('فهد العتيبي')
    await inputLabelled(wrapper, 'رقم الجوال').setValue('500000000')
    await inputLabelled(wrapper, 'البريد الالكتروني').setValue('fahad@example.test')
    await inputLabelled(wrapper, 'اسم المؤسسة').setValue('مؤسسة النور لقطع الغيار')
    await inputLabelled(wrapper, 'الرقم الموحد').setValue('7001234567')
    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('1010123456')
    await inputLabelled(wrapper, 'الرقم الضريبي').setValue('300000000000003')
    for (const [index, input] of wrapper
      .findAll<HTMLInputElement>('input[type="file"]')
      .entries()) {
      await attach(input, pdf(`document-${index}.pdf`))
    }
    await send(wrapper)

    expect(router.currentRoute.value.name).toBe('register')
    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text())
    expect(alerts).toContain('تواصل مع الدعم لأن طلبك رُفض.')
  })
})
