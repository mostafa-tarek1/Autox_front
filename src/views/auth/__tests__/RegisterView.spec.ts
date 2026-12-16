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

/** Answers `traders/register`, and the requirements when given (unread otherwise). */
function useRegisterServer(reply: () => FakeReply, requirements?: unknown) {
  const { requests } = useFakeApi((request) => {
    if (request.method === 'POST' && request.path === 'traders/register') {
      return reply()
    }
    if (request.path === 'traders/registration-requirements' && requirements) {
      return { data: requirements }
    }
    return { status: 404, message: 'غير موجود' }
  })
  /** The registrations sent. */
  return { sent: () => requests.filter((request) => request.method === 'POST') }
}

async function fillForm(wrapper: VueWrapper, commercialRegister = '1010-123 456') {
  await inputLabelled(wrapper, 'الاسم بالكامل').setValue('فهد العتيبي')
  await inputLabelled(wrapper, 'رقم الجوال').setValue('500000000')
  await inputLabelled(wrapper, 'البريد الالكتروني').setValue('fahad@example.test')
  await inputLabelled(wrapper, 'اسم المؤسسة').setValue('مؤسسة النور لقطع الغيار')
  await inputLabelled(wrapper, 'الرقم الموحد').setValue('7001-234 567')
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

describe('register number fields', () => {
  it('takes digits only in the unified number, the commercial register and the VAT number', async () => {
    useRegisterServer(() => ({ status: 500 }))
    const { wrapper } = await mountAt(RegisterView, '/register')

    const typed: Array<[string, string, string]> = [
      ['الرقم الموحد', '7a1#2-3 ٤٥٦٧٨٩', '7123456789'],
      ['رقم السجل التجاري', 'CR 9874563210 9', '9874563210'],
      ['الرقم الضريبي', '3125412541254130000', '312541254125413'],
    ]
    const shown: Array<[string, string]> = []
    for (const [label, text] of typed) {
      const input = inputLabelled(wrapper, label)
      await input.setValue(text)
      shown.push([label, input.element.value])
    }
    expect(shown).toEqual(typed.map(([label, , kept]) => [label, kept]))
  })
})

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
    const { sent } = useRegisterServer(() => ({ status: 201, data: challenge }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(sent()).toHaveLength(1)
    expect(formFields(sent()[0]!.body)).toEqual({
      name: 'فهد العتيبي',
      phone: '500000000',
      email: 'fahad@example.test',
      organization_name: 'مؤسسة النور لقطع الغيار',
      unified_number: '7001234567',
      commercial_register: '1010123456',
      vat_number: '300000000000003',
      'documents[commercial_register]': 'cr.pdf',
      'documents[vat_certificate]': 'vat.pdf',
      'documents[national_address]': 'address.pdf',
    })
    expect(router.currentRoute.value.name).toBe('verify-otp')
    expect(router.currentRoute.value.fullPath).toBe('/verify')
    expect(router.options.history.state.otpToken).toBe('otp-register-1')
  })

  it("asks for the documents and sizes the admin's settings require", async () => {
    const { sent } = useRegisterServer(() => ({ status: 201, data: challenge }), {
      documents: [
        { type: 'commercial_register', label: 'السجل التجاري', required: true },
        { type: 'vat_certificate', label: 'شهادة التسجيل الضريبي', required: true },
        { type: 'national_address', label: 'العنوان الوطني', required: false },
      ],
      max_file_kb: 2048,
      accepted_types: ['application/pdf', 'image/png'],
    })
    const { wrapper } = await mountAt(RegisterView, '/register')
    await flushPromises()

    const files = wrapper.findAll<HTMLInputElement>('input[type="file"]')
    expect(files[2]!.attributes('aria-label')).toContain('اختياري')
    expect(files[0]!.attributes('accept')).toBe('.png,.pdf')

    const large = new File([new Uint8Array(3 * 1024 * 1024)], 'cr.pdf', {
      type: 'application/pdf',
    })
    await attach(files[0]!, large)
    expect(wrapper.text()).toContain('حجم الملف يجب ألا يتجاوز 2 ميجابايت')
    await attach(files[0]!, new File(['x'], 'cr.jpg', { type: 'image/jpeg' }))
    expect(wrapper.text()).toContain('نوع الملف غير مدعوم، المسموح PNG أو PDF')

    await inputLabelled(wrapper, 'الاسم بالكامل').setValue('فهد العتيبي')
    await inputLabelled(wrapper, 'رقم الجوال').setValue('500000000')
    await inputLabelled(wrapper, 'البريد الالكتروني').setValue('fahad@example.test')
    await inputLabelled(wrapper, 'اسم المؤسسة').setValue('مؤسسة النور لقطع الغيار')
    await inputLabelled(wrapper, 'الرقم الموحد').setValue('7001234567')
    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('1010123456')
    await inputLabelled(wrapper, 'الرقم الضريبي').setValue('300000000000003')
    await attach(files[0]!, pdf('cr.pdf'))
    await attach(files[1]!, pdf('vat.pdf'))
    await send(wrapper)

    expect(sent()).toHaveLength(1)
    expect(formFields(sent()[0]!.body)).not.toHaveProperty('documents[national_address]')
  })

  it('checks the form before sending anything', async () => {
    const { sent } = useRegisterServer(() => ({ status: 201, data: challenge }))
    const { wrapper } = await mountAt(RegisterView, '/register')

    await inputLabelled(wrapper, 'رقم السجل التجاري').setValue('12345')
    await inputLabelled(wrapper, 'الرقم الموحد').setValue('6001234567')
    await send(wrapper)

    expect(sent()).toHaveLength(0)
    expect(wrapper.text()).toContain('رقم السجل التجاري مكون من 10 أرقام')
    expect(wrapper.text()).toContain('الرقم الموحد مكون من 10 أرقام ويبدأ بـ 7')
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

  it('puts a refusal about one field under that field (`data.code`)', async () => {
    useRegisterServer(() => ({
      status: 409,
      message: 'الرقم مسجل بالفعل، سجّل دخولك.',
      data: { code: 'phone_registered' },
    }))
    const { wrapper } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(inputLabelled(wrapper, 'رقم الجوال').attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('الرقم مسجل بالفعل، سجّل دخولك.')

    await inputLabelled(wrapper, 'رقم الجوال').setValue('500000001')
    expect(wrapper.text()).not.toContain('الرقم مسجل بالفعل، سجّل دخولك.')
  })

  it('shows a refusal that is not about one field, in the server words', async () => {
    useRegisterServer(() => ({
      status: 409,
      message: 'المنشأة مسجلة بالفعل، تواصل مع الدعم.',
      data: { code: 'organization_registered' },
    }))
    const { wrapper, router } = await mountAt(RegisterView, '/register')

    await fillForm(wrapper)
    await send(wrapper)

    expect(router.currentRoute.value.name).toBe('register')
    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text())
    expect(alerts).toContain('المنشأة مسجلة بالفعل، تواصل مع الدعم.')
  })
})
