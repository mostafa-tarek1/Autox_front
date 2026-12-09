import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter, type RouteLocationRaw } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { TOKEN_STORAGE_KEY } from '@/stores/auth'
import { readStoredSupplierToken, SUPPLIER_TOKEN_STORAGE_KEY } from '@/stores/supplierSession'
import LoginView from '@/views/auth/LoginView.vue'
import VerifyOtpView from '@/views/auth/VerifyOtpView.vue'

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

function challenge(token: string, codeLength = 4) {
  return {
    otp_token: token,
    expires_in_minutes: 5,
    verification: {
      otp_token: token,
      identifier: '+966500000000',
      masked_identifier: '+966******000',
      channel: 'phone',
      code_length: codeLength,
      expires_at: '2026-12-09T10:05:00.000000Z',
    },
  }
}

const signedInSupplier = {
  id: 4,
  organization_name: 'مؤسسة قطع الغيار',
  contact_name: 'مورد تجريبي',
  phone: '+966500000000',
  email: null,
  commercial_register: '1010000009',
  is_vat_registered: false,
  vat_number: null,
  status: 'active',
  status_label: 'مفعّل',
}

function useServer(answer: (request: RecordedRequest) => FakeReply) {
  return useFakeApi(answer, { supplier: { getToken: () => readStoredSupplierToken() } })
}

async function mountView(view: typeof LoginView | typeof VerifyOtpView, at: RouteLocationRaw) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: Page },
      { path: '/verify', name: 'verify-otp', component: Page },
      { path: '/dashboard/login', name: 'supplier-login', component: Page },
      { path: '/dashboard/verify', name: 'supplier-verify', component: Page },
      { path: '/dashboard', name: 'dashboard', component: Page },
      { path: '/dashboard/quotes', name: 'dashboard-quotes', component: Page },
      { path: '/dashboard/suspended', name: 'dashboard-suspended', component: Page },
    ],
  })
  await router.push(at)
  const wrapper = mount(view, {
    props: { session: 'supplier' },
    global: { plugins: [router, i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

async function submitPhone(wrapper: VueWrapper, phone = '500000000') {
  await wrapper.get('input').setValue(phone)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => localStorage.clear())
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('supplier sign-in', () => {
  it('asks the supplier endpoint for a code and goes on to the supplier code screen', async () => {
    const { requests } = useServer(() => ({ status: 201, data: challenge('otp-supplier-1', 6) }))
    const { wrapper, router } = await mountView(LoginView, {
      name: 'supplier-login',
      query: { redirect: '/dashboard/quotes' },
    })

    expect(wrapper.text()).not.toContain('انشاء حساب جديد')
    await submitPhone(wrapper)

    expect(requests).toHaveLength(1)
    expect(requests[0]!.method).toBe('POST')
    expect(requests[0]!.path).toBe('supplier/auth/sign-in')
    expect(requests[0]!.headers.get('Authorization')).toBeNull()
    expect(router.currentRoute.value.name).toBe('supplier-verify')
    expect(router.options.history.state).toMatchObject({
      otpToken: 'otp-supplier-1',
      codeLength: 6,
      redirect: '/dashboard/quotes',
    })
  })

  it('says when the number is not a supplier', async () => {
    useServer(() => ({ status: 404, message: 'الرقم غير مسجل كمورد' }))
    const { wrapper, router } = await mountView(LoginView, { name: 'supplier-login' })

    await submitPhone(wrapper)

    expect(document.body.textContent).toContain('هذا الرقم غير مسجل كمورد لدينا')
    expect(router.currentRoute.value.name).toBe('supplier-login')
  })

  it('shows the suspended screen with the reason to a suspended supplier', async () => {
    useServer(() => ({
      status: 403,
      message: 'حسابك موقوف.',
      data: { status: 'suspended', status_reason: 'مستندات منتهية' },
    }))
    const { wrapper, router } = await mountView(LoginView, { name: 'supplier-login' })

    await submitPhone(wrapper)

    expect(router.currentRoute.value.name).toBe('dashboard-suspended')
    expect(router.options.history.state.reason).toBe('مستندات منتهية')
  })

  it('shows the suspended screen when the code step says the supplier is suspended', async () => {
    // A suspension revokes the tokens: the renewal's 401 led here, and the sign-in says why.
    useServer(() => ({
      status: 403,
      message: 'حسابك موقوف.',
      data: { status: 'suspended', status_reason: 'مستندات منتهية' },
    }))
    const { wrapper, router } = await mountView(VerifyOtpView, {
      name: 'supplier-verify',
      state: { otpToken: 'otp-supplier-1', codeLength: 4, redirect: '/dashboard/quotes' },
    })

    await wrapper.get('input').setValue('1234')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('dashboard-suspended')
    expect(router.options.history.state.reason).toBe('مستندات منتهية')
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it("keeps the supplier's token apart from the trader's and opens the page asked for", async () => {
    const { requests } = useServer(() => ({
      data: { token: 'jwt-supplier', supplier: signedInSupplier },
    }))
    const { wrapper, router } = await mountView(VerifyOtpView, {
      name: 'supplier-verify',
      state: { otpToken: 'otp-supplier-1', codeLength: 6, redirect: '/dashboard/quotes' },
    })

    expect(wrapper.findAll('input')).toHaveLength(6)
    await wrapper.get('input').setValue('123456')
    await flushPromises()

    expect(requests[0]!.path).toBe('supplier/auth/verify')
    expect(requests[0]!.body).toEqual({ otp_token: 'otp-supplier-1', code: '123456' })
    expect(localStorage.getItem(SUPPLIER_TOKEN_STORAGE_KEY)).toBe('jwt-supplier')
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/dashboard/quotes')
  })

  it('resends the code from the supplier endpoint', async () => {
    const { requests } = useServer(() => ({ data: challenge('otp-supplier-2') }))
    const { wrapper } = await mountView(VerifyOtpView, {
      name: 'supplier-verify',
      state: { otpToken: 'otp-supplier-1' },
    })

    await wrapper.get('button[type="button"]').trigger('click')
    await flushPromises()

    expect(requests[0]!.path).toBe('supplier/auth/resend')
    expect(requests[0]!.body).toEqual({ otp_token: 'otp-supplier-1' })
  })

  it('sends a supplier without a code back to the supplier sign-in', async () => {
    useServer(() => ({ status: 404 }))
    const { router } = await mountView(VerifyOtpView, '/dashboard/verify')

    expect(router.currentRoute.value.name).toBe('supplier-login')
  })
})
