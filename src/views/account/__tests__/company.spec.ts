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
  return wrapper.findAll('button').filter((button) => button.attributes('aria-label')?.startsWith('عرض'))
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

  it("says what the server said when the file is gone", async () => {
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
