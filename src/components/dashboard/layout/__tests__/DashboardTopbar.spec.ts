import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import DashboardTopbar from '@/components/dashboard/layout/DashboardTopbar.vue'
import { i18n } from '@/plugins/i18n'
import { createAppRouter } from '@/router'
import type { ApiNotification } from '@/services/api/notifications'
import type { SupplierMe } from '@/services/api/supplier/account'
import { readStoredSupplierToken, SUPPLIER_TOKEN_STORAGE_KEY } from '@/stores/supplierSession'

const supplierMe: SupplierMe = {
  id: 4,
  organization_name: 'مؤسسة قطع الغيار',
  contact_name: 'مورد تجريبي',
  phone: '+966500000000',
  email: null,
  commercial_register: '1010000009',
  is_vat_registered: true,
  vat_number: '300000000000003',
  status: 'active',
  status_label: 'مفعّل',
  terms: { current_version: 2, accepted: true },
  readiness: { can_sell: true, blockers: [] },
  profile: { has_bank_account: false, bank_change_pending: false, has_pin: true },
}

function notification(id: number, event: string, title: string, read = false): ApiNotification {
  return {
    id,
    title,
    body: 'راجع الطلب من لوحة التحكم.',
    type: 'system',
    type_label: 'النظام',
    data: { event },
    action_url: null,
    is_read: read,
    read_at: null,
    sent_at: '2026-12-01T06:39:00.000000Z',
    created_at: '2026-12-01T06:39:00.000000Z',
  }
}

function useSupplierServer(handler: (request: RecordedRequest) => FakeReply | undefined) {
  return useFakeApi(
    (request) =>
      handler(request) ??
      (request.path === 'supplier/me'
        ? { data: supplierMe }
        : request.path === 'supplier/notifications/unread-count'
          ? { data: { unread_count: 2 } }
          : { status: 404, message: 'غير موجود' }),
    { supplier: { getToken: () => readStoredSupplierToken() } },
  )
}

async function mountTopbar(path = '/dashboard') {
  const router = createAppRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(DashboardTopbar, {
    global: { plugins: [createPinia(), i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(SUPPLIER_TOKEN_STORAGE_KEY, 'supplier-token')
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('DashboardTopbar', () => {
  it("shows the supplier's name and unread count, with the supplier's token", async () => {
    const { requests } = useSupplierServer(() => undefined)
    const { wrapper } = await mountTopbar()

    expect(wrapper.text()).toContain('مورد تجريبي')
    expect(wrapper.get('button[aria-haspopup="dialog"]').text()).toBe('2')
    expect(
      requests.map((request) => [request.path, request.headers.get('Authorization')]).sort(),
    ).toEqual([
      ['supplier/me', 'Bearer supplier-token'],
      ['supplier/notifications/unread-count', 'Bearer supplier-token'],
    ])
    wrapper.unmount()
  })

  it('opens the latest supplier notifications from the bell, then reads them', async () => {
    const { requests } = useSupplierServer((request) => {
      if (request.path.startsWith('supplier/notifications?')) {
        return {
          data: {
            notifications: [
              notification(41, 'availability_request', 'طلب توفر جديد رقم 7KQ2MZ9WXA'),
              notification(40, 'rfq_request', 'طلب عرض سعر جديد', true),
            ],
            meta: { current_page: 1, last_page: 1, total: 2 },
          },
        }
      }
      if (request.path === 'supplier/notifications/mark-all-read') {
        return { data: { marked_count: 1 } }
      }
      return undefined
    })
    const { wrapper } = await mountTopbar()
    const bell = wrapper.get('button[aria-haspopup="dialog"]')

    expect(bell.attributes('aria-expanded')).toBe('false')
    await bell.trigger('click')
    await flushPromises()

    expect(bell.attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('طلب توفر جديد رقم 7KQ2MZ9WXA')
    expect(wrapper.text()).toContain('طلب عرض سعر جديد')
    expect(requests.slice(-2).map((request) => [request.method, request.path])).toEqual([
      ['GET', 'supplier/notifications?page=1&per_page=10'],
      ['POST', 'supplier/notifications/mark-all-read'],
    ])
    expect(bell.text()).toBe('')

    await bell.trigger('click')
    expect(bell.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it("shows a payout's amount under its title, with the reference or the reason", async () => {
    useSupplierServer((request) => {
      if (request.path.startsWith('supplier/notifications?')) {
        return {
          data: {
            notifications: [
              {
                ...notification(43, 'withdrawal_executed', 'تم تنفيذ السحب'),
                data: { event: 'withdrawal_executed', amount: '1500.00', reference: 'K7M2Q9XA4B' },
              },
              {
                ...notification(42, 'withdrawal_rejected', 'رُفض طلب السحب'),
                data: { event: 'withdrawal_rejected', amount: '150.00', reason: 'الاسم لا يطابق' },
              },
            ],
            meta: { current_page: 1, last_page: 1, total: 2 },
          },
        }
      }
      return request.path === 'supplier/notifications/mark-all-read' ? { data: {} } : undefined
    })
    const { wrapper } = await mountTopbar()

    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
    await flushPromises()

    const lines = wrapper.findAll('[role="dialog"] li').map((line) => line.text())
    expect(lines[0]).toContain('تم تنفيذ السحب')
    expect(lines[0]).toContain('1,500')
    expect(lines[0]).toContain('رقم طلب السحب: K7M2Q9XA4B')
    expect(lines[0]).not.toContain('راجع الطلب من لوحة التحكم.')
    expect(lines[1]).toContain('150')
    expect(lines[1]).toContain('السبب: الاسم لا يطابق')
    wrapper.unmount()
  })

  it('signs the supplier out and goes to the supplier sign-in', async () => {
    const { requests } = useSupplierServer((request) =>
      request.path === 'supplier/auth/sign-out' ? { data: [] } : undefined,
    )
    const { wrapper, router } = await mountTopbar()

    await wrapper.get('button[aria-label="قائمة المستخدم"]').trigger('click')
    const signOut = wrapper
      .findAll('[role="menuitem"]')
      .find((item) => item.text() === 'تسجيل الخروج')!
    await signOut.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('supplier-login'))

    const request = requests.find((entry) => entry.path === 'supplier/auth/sign-out')!
    expect(request.method).toBe('POST')
    expect(request.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
    wrapper.unmount()
  })
})
