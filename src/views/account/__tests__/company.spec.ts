import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import type { TraderAccount } from '@/services/api/auth'
import { useAuthStore } from '@/stores/auth'
import AccountCompanyView from '@/views/account/AccountCompanyView.vue'

const mounted: VueWrapper[] = []
const { createObjectURL, revokeObjectURL } = URL
const FILES = 'https://host/partsx-dashboard/web/v1/traders/me/documents'

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  Object.assign(URL, { createObjectURL, revokeObjectURL })
})

function document(type: string, label: string) {
  return {
    type,
    type_label: label,
    original_name: `${type}.pdf`,
    uploaded_at: '2026-12-01T09:00:00Z',
    url: `${FILES}/${type}`,
  }
}

function mountCompany() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().account = {
    organization: { name: 'مؤسسة', commercial_register: '1010', vat_number: '3000' },
    documents: [
      document('commercial_register', 'السجل التجاري'),
      document('vat_certificate', 'الشهادة الضريبية'),
    ],
    document_files: {
      commercial_register: { has_file: true, url: `${FILES}/commercial_register` },
      vat_certificate: { has_file: false, url: null },
      national_address: { has_file: false, url: null },
    },
  } as unknown as TraderAccount
  const wrapper = mount(AccountCompanyView, { global: { plugins: [pinia, i18n] } })
  mounted.push(wrapper)
  return wrapper
}

function eyes(wrapper: VueWrapper) {
  return wrapper
    .findAll('button')
    .filter((button) => button.attributes('aria-label')?.startsWith('عرض'))
}

describe('«معلومات المؤسسة»: the documents', () => {
  it('shows the eye only where there is a file, and opens it with the token', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn<() => void>() }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    Object.assign(URL, {
      createObjectURL: vi.fn<() => string>(() => 'blob:register'),
      revokeObjectURL: vi.fn<() => void>(),
    })
    const { requests } = useFakeApi(() => ({ data: {} }))
    const wrapper = mountCompany()

    expect(eyes(wrapper).map((eye) => eye.attributes('aria-label'))).toEqual(['عرض السجل التجاري'])

    await eyes(wrapper)[0]?.trigger('click')
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual([
      'traders/me/documents/commercial_register',
    ])
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer test-token')
    expect(tab.location.href).toBe('blob:register')
  })

  it('says what the server said when the file is gone', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn<() => void>() }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    useFakeApi(() => ({ status: 404, message: 'لا يوجد ملف محفوظ لهذا المستند.' }))
    const wrapper = mountCompany()

    await eyes(wrapper)[0]?.trigger('click')
    await flushPromises()

    expect(tab.close).toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toBe('لا يوجد ملف محفوظ لهذا المستند.')
  })
})

const REQUIREMENTS = {
  documents: [],
  max_file_kb: 2048,
  accepted_types: ['application/pdf', 'image/jpeg', 'image/png'],
}

function pencil(wrapper: VueWrapper) {
  return wrapper.get('button[aria-label="تعديل السجل التجاري"]')
}

/** Presses the pencil, then «picks» `file` in the hidden input the picker belongs to. */
async function replaceWith(wrapper: VueWrapper, file: File) {
  const picker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
  await pencil(wrapper).trigger('click')
  expect(picker).toHaveBeenCalledOnce()
  const input = wrapper.get<HTMLInputElement>('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

function pdf(name = 'cr-2026.pdf', size?: number): File {
  const file = new File(['%PDF'], name, { type: 'application/pdf' })
  if (size !== undefined) {
    Object.defineProperty(file, 'size', { value: size })
  }
  return file
}

describe('«معلومات المؤسسة»: replacing a document', () => {
  it('sends the picked file alone as a change request and shows it waiting', async () => {
    const { requests } = useFakeApi((request) => {
      if (request.path === 'traders/registration-requirements') {
        return { data: REQUIREMENTS }
      }
      return {
        status: 201,
        message: 'تم إرسال طلب التعديل.',
        data: {
          ...useAuthStore().account,
          pending_change_requests: [
            {
              id: 5,
              kind: 'profile',
              kind_label: 'بيانات المنشأة',
              created_at: '2026-12-10T09:00:00+03:00',
            },
          ],
        },
      }
    })
    const wrapper = mountCompany()

    await replaceWith(wrapper, pdf())

    // The pencil no longer opens the details form, which has no documents.
    expect(window.document.body.querySelector('[role="dialog"] form')).toBeNull()
    const sent = requests.find((request) => request.method === 'POST')!
    expect(sent.path).toBe('traders/me/change-requests/profile')
    const form = sent.body as FormData
    expect([...form.keys()]).toEqual(['documents[commercial_register]'])
    expect((form.get('documents[commercial_register]') as File).name).toBe('cr-2026.pdf')
    expect(wrapper.text()).toContain('طلب تعديل بيانات المنشأة قيد مراجعة الإدارة')
    expect(window.document.body.textContent).toContain(i18n.global.t('account.review.title'))
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('says why the API refused it (one request at a time)', async () => {
    useFakeApi((request) =>
      request.path === 'traders/registration-requirements'
        ? { data: REQUIREMENTS }
        : {
            status: 409,
            message: 'لديك طلب تعديل قيد المراجعة.',
            data: { code: 'change_request_open' },
          },
    )
    const wrapper = mountCompany()

    await replaceWith(wrapper, pdf())

    expect(wrapper.get('[role="alert"]').text()).toBe('لديك طلب تعديل قيد المراجعة.')
    expect(window.document.body.textContent).not.toContain(i18n.global.t('account.review.title'))
  })

  it("shows the API's message on the file itself", async () => {
    useFakeApi((request) =>
      request.path === 'traders/registration-requirements'
        ? { data: REQUIREMENTS }
        : {
            status: 422,
            message: 'البيانات غير صالحة.',
            data: [{ 'documents.commercial_register': ['نوع الملف غير مقبول.'] }],
          },
    )
    const wrapper = mountCompany()

    await replaceWith(wrapper, pdf())

    expect(wrapper.get('[role="alert"]').text()).toBe('نوع الملف غير مقبول.')
  })

  it('refuses another type or a file past the admin limit before sending it', async () => {
    const { requests } = useFakeApi(() => ({ data: REQUIREMENTS }))
    const wrapper = mountCompany()

    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.png,.jpg,.jpeg,.pdf')

    await replaceWith(wrapper, new File(['x'], 'cr.docx'))
    expect(wrapper.get('[role="alert"]').text()).toBe(
      i18n.global.t('auth.errors.fileType', { types: 'PNG أو JPG أو PDF' }),
    )

    vi.restoreAllMocks()
    await replaceWith(wrapper, pdf('cr.pdf', 2048 * 1024 + 1))
    expect(wrapper.get('[role="alert"]').text()).toBe(
      i18n.global.t('auth.errors.fileSize', { size: 2 }),
    )

    expect(requests.map((request) => request.path)).toEqual(['traders/registration-requirements'])
  })
})
