import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import RegisterView from '@/views/auth/RegisterView.vue'

import { attach, formFields, inputLabelled, mountAt, pdf, unmountAll } from './authKit'

const challenge = {
  otp_token: 'otp-register-1',
  expires_in_minutes: 5,
  verification: {
    otp_token: 'otp-register-1',
    identifier: '+966500000000',
    masked_identifier: '+966******000',
    channel: 'phone',
    code_length: 4,
    expires_at: '2026-12-07T10:05:00.000000Z',
  },
}

function useRegisterServer(reply: () => FakeReply) {
  return useFakeApi((request) =>
    request.method === 'POST' && request.path === 'traders/register'
      ? reply()
      : { status: 404, message: 'غير موجود' },
  )
}

async function fillForm(wrapper: VueWrapper, commercialRegister = '1010-123 456') {
  await inputLabelled(wrapper, 'الاسم بالكامل').setValue('فهد العتيبي')
  await inputLabelled(wrapper, 'رقم الجوال').setValue('500000000')
  await inputLabelled(wrapper, 'البريد الالكتروني').setValue('fahad@example.test')
  await inputLabelled(wrapper, 'اسم المؤسسة').setValue('مؤسسة النور لقطع الغيار')
  await inputLabelled(wrapper, 'رقم السجل التجاري').setValue(commercialRegister)
  await inputLabelled(wrapper, 'الرقم الضريبي').setValue('300000000000003')
  const files = wrapper.findAll<HTMLInputElement>('input[type="file"]')
  await attach(files[0]!, pdf('cr.pdf'))
  await attach(files[1]!, pdf('vat.pdf'))
  await attach(files[2]!, pdf('address.pdf'))
}

async function send(wrapper: VueWrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => localStorage.clear())
afterEach(unmountAll)

describe('register sign-in line', () => {
  it('sends a trader who already has an account to sign in', async () => {
    const { wrapper } = await mountAt(RegisterView, '/register')
    const link = wrapper.findAll('a').find((anchor) => anchor.text() === 'تسجيل الدخول')

    expect(wrapper.text()).toContain('هل لديك حساب؟')
    expect(link?.attributes('href')).toBe('/login')
  })

  it('leaves it out when a rejected trader resubmits', async () => {
    useFakeApi(() => ({ status: 401 }))
    const { wrapper } = await mountAt(RegisterView, '/account-rejected/resubmit', {
      resubmit: true,
    })

    expect(wrapper.text()).not.toContain('هل لديك حساب؟')
  })
})

describe('registration', () => {
  it('sends the details and documents as multipart, then verifies the number with the token in history state', async () => {
    const { requests } = useRegisterServer(() => ({ status: 201, data: challenge }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(requests).toHaveLength(1)
    expect(formFields(requests[0]!.body)).toEqual({
      name: 'فهد العتيبي',
      phone: '500000000',
      email: 'fahad@example.test',
      organization_name: 'مؤسسة النور لقطع الغيار',
      commercial_register: '1010-123 456',
      vat_number: '300000000000003',
      'documents[commercial_register]': 'cr.pdf',
      'documents[vat_certificate]': 'vat.pdf',
      'documents[national_address]': 'address.pdf',
    })
    expect(router.currentRoute.value.name).toBe('verify-otp')
    expect(router.currentRoute.value.fullPath).toBe('/verify')
    expect(router.options.history.state.otpToken).toBe('otp-register-1')
  })

  it('checks the form before sending anything', async () => {
    const { requests } = useRegisterServer(() => ({ status: 201, data: challenge }))
    const { wrapper } = await mountAt(RegisterView, '/register')

    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('12345')
    await send(wrapper)

    expect(requests).toHaveLength(0)
    expect(wrapper.text()).toContain('رقم السجل التجاري مكون من 10 أرقام')
    expect(wrapper.text()).toContain('يرجى ارفاق المستندات المطلوبة')
    expect(wrapper.findAll('input[type="file"][aria-invalid="true"]')).toHaveLength(3)
  })

  it("puts the server's validation errors on their fields and documents", async () => {
    useRegisterServer(() => ({
      status: 422,
      message: 'رقم السجل التجاري غير صحيح.',
      data: [
        {
          commercial_register: ['رقم السجل التجاري غير صحيح.'],
          'documents.vat_certificate': ['حجم ملف شهادة الضريبة كبير.'],
        },
      ],
    }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(router.currentRoute.value.name).toBe('register')
    expect(wrapper.text()).toContain('رقم السجل التجاري غير صحيح.')
    expect(wrapper.text()).toContain('حجم ملف شهادة الضريبة كبير.')
    const files = wrapper.findAll('input[type="file"]')
    expect(files[1]!.attributes('aria-invalid')).toBe('true')
    expect(files[0]!.attributes('aria-invalid')).toBeUndefined()

    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('1010123457')
    expect(wrapper.text()).not.toContain('رقم السجل التجاري غير صحيح.')
  })

  it('shows a refusal that is not about one field, in the server words', async () => {
    useRegisterServer(() => ({ status: 409, message: 'المنشأة مسجلة بالفعل، تواصل مع الدعم.' }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(router.currentRoute.value.name).toBe('register')
    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text())
    expect(alerts).toContain('المنشأة مسجلة بالفعل، تواصل مع الدعم.')
  })
})
