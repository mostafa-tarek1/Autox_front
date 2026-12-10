import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { BankAccountList } from '@/services/api/bankAccounts'
import type { SupplierChangeRequest, SupplierMe } from '@/services/api/supplier/account'
import ProfileView from '@/views/dashboard/finance/ProfileView.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

const FAKE_IBAN = 'SA0000000000000000000000'

const me: SupplierMe = {
  id: 3,
  organization_name: 'مؤسسة الاختبار للقطع',
  contact_name: 'مورد تجريبي',
  phone: '+966500000000',
  email: 'supplier@example.test',
  commercial_register: '0000000000',
  is_vat_registered: true,
  vat_number: '300000000000003',
  status: 'active',
  status_label: 'نشط',
  terms: { current_version: 1, accepted: true },
  readiness: { can_sell: true, blockers: [] },
  profile: { has_bank_account: true, bank_change_pending: false, has_pin: true },
  unified_number: '7001234567',
  national_address: 'RRRD2929، الرياض',
  documents: [
    {
      type: 'commercial_register',
      type_label: 'السجل التجاري',
      url: 'https://api.test/web/v1/supplier/documents/commercial_register',
      uploaded_at: '2026-12-10T09:00:00+03:00',
    },
    { type: 'vat_certificate', type_label: 'شهادة الضريبة', url: null, uploaded_at: null },
    { type: 'national_address', type_label: 'العنوان الوطني', url: null, uploaded_at: null },
  ],
  pending_changes: { profile: null, phone: null },
}

const sentRequest: SupplierChangeRequest = {
  id: 4,
  kind: 'profile',
  kind_label: 'تعديل البيانات',
  status: 'pending',
  status_label: 'بانتظار المراجعة',
  changes: [{ field: 'contact_name', label: 'اسم المسؤول', old: 'مورد تجريبي', new: 'مورد جديد' }],
  documents: [],
  reason: null,
  created_at: '2026-12-10T09:00:00.000000Z',
  reviewed_at: null,
}

const phoneChallenge = {
  otp_token: 'phone-otp',
  expires_in_minutes: 5,
  verification: {
    otp_token: 'phone-otp',
    identifier: '+966511111111',
    masked_identifier: '+966******111',
    channel: 'sms',
    code_length: 4,
    expires_at: '2026-12-10T09:05:00.000000Z',
  },
}

const accounts: BankAccountList = {
  bank_accounts: [
    {
      id: 9,
      bank_name: 'مصرف الراجحي',
      iban: FAKE_IBAN,
      iban_masked: 'SA00 **** **** **** **** 0000',
      account_holder: 'مؤسسة الاختبار للقطع',
      status: 'approved',
      status_label: 'معتمد',
      is_default: true,
      rejection_reason: null,
      pending_change: null,
      change_rejection_reason: null,
      submitted_at: '2026-11-28T09:40:50.000000Z',
    },
  ],
  max: 5,
}

const noRequests = { change_requests: [], meta: { current_page: 1, last_page: 1, total: 0 } }

function reply(request: RecordedRequest): FakeReply {
  switch (request.path) {
    case 'supplier/me':
      return { data: me }
    case 'supplier/change-requests?page=1&sort=newest':
      return { data: noRequests }
    case 'supplier/pin':
      return { data: { pin: '7391', pin_length: 4 } }
    case 'supplier/bank-accounts':
      return { data: accounts }
    default:
      return { status: 404 }
  }
}

async function mountProfile(handler: (request: RecordedRequest) => FakeReply = reply) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const wrapper = mount(ProfileView, { global: { plugins: [i18n] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, ...server }
}

const card = (wrapper: VueWrapper, headingId: string) =>
  wrapper.find(`section[aria-labelledby="${headingId}"]`)

const dialogs = () => [...document.querySelectorAll('[role="dialog"]')] as HTMLElement[]

async function openEdit(wrapper: VueWrapper, headingId: string): Promise<HTMLElement> {
  await card(wrapper, headingId)
    .findAll('button')
    .find((button) => button.text() === 'تعديل')!
    .trigger('click')
  await flushPromises()
  return dialogs().at(-1)!
}

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

async function submit(dialog: HTMLElement) {
  ;(dialog.querySelector('button[type="submit"]') as HTMLButtonElement).click()
  await flushPromises()
}

const posts = (requests: RecordedRequest[]) =>
  requests.filter((request) => request.method !== 'GET')

describe('supplier profile', () => {
  it('reads everything with the supplier session, and nothing from the trader account', async () => {
    const { requests } = await mountProfile()

    expect(requests.map((request) => request.path).sort()).toEqual([
      'supplier/bank-accounts',
      'supplier/change-requests?page=1&sort=newest',
      'supplier/me',
      'supplier/pin',
    ])
    expect(requests.map((request) => request.headers.get('Authorization'))).toEqual(
      requests.map(() => 'Bearer supplier-token'),
    )
  })

  it("shows the contact's and the organization's details from supplier/me", async () => {
    const { wrapper } = await mountProfile()

    const personal = card(wrapper, 'personal-title').text()
    expect(personal).toContain('مورد تجريبي')
    expect(personal).toContain('supplier@example.test')
    expect(personal).toContain('+966 500000000')
    // The design's order: name, mobile, email.
    expect(personal.indexOf('+966 500000000')).toBeLessThan(
      personal.indexOf('supplier@example.test'),
    )

    const company = card(wrapper, 'company-title').text()
    expect(company).toContain('مؤسسة الاختبار للقطع')
    expect(company).toContain('300000000000003')
    expect(company).toContain('7001234567')
    expect(company).toContain('RRRD2929، الرياض')
    expect(wrapper.text()).toContain('مصرف الراجحي')
    // The three documents: only the one on file can be opened.
    const views = card(wrapper, 'company-title')
      .findAll('button[aria-label]')
      .map((button) => button.attributes('aria-label'))
    expect(views).toContain('عرض السجل التجاري')
    expect(views).not.toContain('عرض السجل الضريبي')
    expect(company).toContain('لم يُرفع')
    // No request yet: no history card.
    expect(card(wrapper, 'change-requests-title').exists()).toBe(false)
  })

  it('sends a new name to the admin, and shows it waiting once the page reads it again', async () => {
    let sent = false
    const { wrapper, requests } = await mountProfile((request) => {
      if (request.path === 'supplier/change-requests/profile') {
        sent = true
        return { status: 201, message: 'تم إرسال طلبك.', data: sentRequest }
      }
      if (request.path === 'supplier/me' && sent) {
        return {
          data: {
            ...me,
            pending_changes: {
              profile: {
                id: 4,
                created_at: '2026-12-10T09:00:00.000000Z',
                fields: ['contact_name'],
                documents: [],
              },
              phone: null,
            },
          },
        }
      }
      if (request.path.startsWith('supplier/change-requests?') && sent) {
        return {
          data: {
            change_requests: [sentRequest],
            meta: { current_page: 1, last_page: 1, total: 1 },
          },
        }
      }
      return reply(request)
    })

    const dialog = await openEdit(wrapper, 'personal-title')
    const [name] = [...dialog.querySelectorAll('input')]
    await type(name!, 'مورد جديد')
    await submit(dialog)

    const [post] = posts(requests)
    expect(post).toMatchObject({ method: 'POST', path: 'supplier/change-requests/profile' })
    expect(post?.headers.get('Authorization')).toBe('Bearer supplier-token')
    const form = post?.body as FormData
    expect(form.get('contact_name')).toBe('مورد جديد')
    expect(form.get('email')).toBe('supplier@example.test')
    expect(document.body.textContent).toContain('تم ارسال البيانات الجديدة')
    // The old details stay until the admin approves; the request waits, and can be withdrawn.
    const personal = card(wrapper, 'personal-title').text()
    expect(personal).toContain('مورد تجريبي')
    expect(personal).toContain('تعديل البيانات بانتظار موافقة الإدارة')
    const history = card(wrapper, 'change-requests-title').text()
    expect(history).toContain('اسم المسؤول')
    expect(history).toContain('مورد جديد')
    expect(history).toContain('بانتظار المراجعة')
  })

  it('changes the mobile with a code sent to the new number', async () => {
    const { wrapper, requests } = await mountProfile((request) => {
      if (request.path === 'supplier/change-requests/phone') {
        return { status: 201, data: phoneChallenge }
      }
      if (request.path === 'supplier/change-requests/phone/verify') {
        return { status: 201, data: { ...sentRequest, id: 5, kind: 'phone' } }
      }
      return reply(request)
    })

    const dialog = await openEdit(wrapper, 'personal-title')
    const inputs = [...dialog.querySelectorAll('input')]
    await type(inputs.at(-1)!, '0511111111')
    await submit(dialog)

    expect(posts(requests)).toMatchObject([
      { path: 'supplier/change-requests/phone', body: { phone: '0511111111' } },
    ])
    await type(dialogs().at(-1)!.querySelector('input') as HTMLInputElement, '1234')

    expect(posts(requests).at(-1)).toMatchObject({
      path: 'supplier/change-requests/phone/verify',
      body: { otp_token: 'phone-otp', code: '1234' },
    })
    expect(document.body.textContent).toContain('تم ارسال البيانات الجديدة')
  })

  it('shows a refused new number under the mobile field', async () => {
    const { wrapper, requests } = await mountProfile((request) =>
      request.path === 'supplier/change-requests/phone'
        ? {
            status: 422,
            message: 'تعذّر تقديم الطلب بهذه البيانات. تواصل مع Parts X.',
            data: { code: 'change_not_possible' },
          }
        : reply(request),
    )

    const dialog = await openEdit(wrapper, 'personal-title')
    const phone = [...dialog.querySelectorAll('input')].at(-1)!
    await type(phone, '0500000202')
    await submit(dialog)

    expect(posts(requests).map((request) => request.path)).toEqual([
      'supplier/change-requests/phone',
    ])
    const error = dialog.querySelector(`#${phone.getAttribute('aria-describedby')}`)
    expect(error?.textContent).toContain('تعذّر تقديم الطلب بهذه البيانات')
  })

  it("sends only the company's changed details and a new document, the VAT number locked", async () => {
    const { wrapper, requests } = await mountProfile((request) =>
      request.path === 'supplier/change-requests/profile'
        ? { status: 201, data: sentRequest }
        : reply(request),
    )

    const dialog = await openEdit(wrapper, 'company-title')
    const inputs = [...dialog.querySelectorAll<HTMLInputElement>('input:not([type="file"])')]
    // Name, commercial register, VAT number (the admin's only), national address, unified number.
    expect(inputs.map((input) => input.disabled)).toEqual([false, false, true, false, false])
    await type(inputs[4]!, '7009876543')
    const file = new File(['%PDF'], 'vat.pdf', { type: 'application/pdf' })
    const fileInput = dialog.querySelectorAll<HTMLInputElement>('input[type="file"]')[1]!
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fileInput.dispatchEvent(new Event('change'))
    await flushPromises()
    await submit(dialog)

    const form = posts(requests)[0]?.body as FormData
    expect([...form.keys()]).toEqual(['unified_number', 'documents[vat_certificate]'])
    expect(form.get('unified_number')).toBe('7009876543')
    expect(form.get('documents[vat_certificate]')).toBe(file)
  })

  it("shows the API's refusal in the form", async () => {
    const { wrapper } = await mountProfile((request) =>
      request.path === 'supplier/change-requests/profile'
        ? {
            status: 409,
            message: 'لديك طلب تعديل بيانات قيد المراجعة.',
            data: { code: 'change_request_open' },
          }
        : reply(request),
    )

    const dialog = await openEdit(wrapper, 'company-title')
    await type(dialog.querySelector('input')!, 'مؤسسة جديدة')
    await submit(dialog)

    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'لديك طلب تعديل بيانات قيد المراجعة.',
    )
  })

  it('reads the change requests again in a new language, leaving an open form as typed', async () => {
    const english: SupplierChangeRequest = {
      ...sentRequest,
      kind_label: 'Profile change',
      status_label: 'Awaiting review',
      changes: [{ ...sentRequest.changes[0]!, label: 'Contact name' }],
    }
    const { wrapper, requests } = await mountProfile((request) =>
      request.path.startsWith('supplier/change-requests?')
        ? {
            data: {
              change_requests: [
                request.headers.get('Accept-Language') === 'en' ? english : sentRequest,
              ],
              meta: { current_page: 1, last_page: 1, total: 1 },
            },
          }
        : reply(request),
    )
    const dialog = await openEdit(wrapper, 'personal-title')
    const [name] = [...dialog.querySelectorAll('input')]
    await type(name!, 'مورد جديد')

    i18n.global.locale.value = 'en'
    await flushPromises()
    try {
      const reads = (path: string) =>
        requests
          .filter((request) => request.path.startsWith(path))
          .map((request) => request.headers.get('Accept-Language'))
      expect(reads('supplier/change-requests?')).toEqual(['ar', 'en'])
      // The details the form started from are not read again.
      expect(reads('supplier/me')).toEqual(['ar'])
      const history = card(wrapper, 'change-requests-title').text()
      expect(history).toContain('Contact name')
      expect(history).toContain('Awaiting review')
      expect(name!.isConnected).toBe(true)
      expect(name!.value).toBe('مورد جديد')
    } finally {
      i18n.global.locale.value = 'ar'
      await flushPromises()
    }
  })

  it('withdraws a waiting phone change, and lists why a request was refused', async () => {
    let withdrawn = false
    const refused: SupplierChangeRequest = {
      ...sentRequest,
      id: 2,
      status: 'rejected',
      status_label: 'مرفوض',
      reason: 'المستند غير واضح',
      documents: [{ type: 'vat_certificate', type_label: 'شهادة الضريبة' }],
      reviewed_at: '2026-12-09T10:00:00.000000Z',
    }
    const { wrapper, requests } = await mountProfile((request) => {
      if (request.method === 'DELETE') {
        withdrawn = true
        return { data: { ...sentRequest, id: 5, kind: 'phone', status: 'cancelled' } }
      }
      if (request.path === 'supplier/me') {
        const phone = withdrawn
          ? null
          : { id: 5, phone: '+966511111111', created_at: '2026-12-10T09:00:00.000000Z' }
        return { data: { ...me, pending_changes: { profile: null, phone } } }
      }
      if (request.path.startsWith('supplier/change-requests?')) {
        return {
          data: { change_requests: [refused], meta: { current_page: 1, last_page: 1, total: 1 } },
        }
      }
      return reply(request)
    })

    const history = card(wrapper, 'change-requests-title').text()
    expect(history).toContain('مرفوض')
    expect(history).toContain('سبب الرفض: المستند غير واضح')
    expect(history).toContain('المستندات المرفقة: شهادة الضريبة')

    const personal = card(wrapper, 'personal-title')
    expect(personal.text()).toContain('تغيير الجوال إلى')
    expect(personal.text()).toContain('+966 511111111')
    await personal
      .findAll('button')
      .find((button) => button.text() === 'سحب الطلب')!
      .trigger('click')
    await flushPromises()

    expect(posts(requests)).toMatchObject([
      { method: 'DELETE', path: 'supplier/change-requests/5' },
    ])
    expect(card(wrapper, 'personal-title').text()).not.toContain('تغيير الجوال إلى')
  })
})
