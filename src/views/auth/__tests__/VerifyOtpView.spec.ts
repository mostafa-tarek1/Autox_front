import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import { TOKEN_STORAGE_KEY } from '@/stores/auth'
import VerifyOtpView from '@/views/auth/VerifyOtpView.vue'

import { mountAt, unmountAll } from './authKit'

const underReview = {
  id: 7,
  name: 'فهد العتيبي',
  phone: '+966500000000',
  email: 'fahad@example.test',
  status: 'under_review',
  can_use_platform: false,
}

function challenge(token: string) {
  return {
    otp_token: token,
    expires_in_minutes: 5,
    verification: {
      otp_token: token,
      identifier: '+966500000000',
      masked_identifier: '+966******000',
      channel: 'phone',
      code_length: 4,
      expires_at: '2026-12-07T10:05:00.000000Z',
    },
  }
}

function useOtpServer(answers: { verify?: () => FakeReply; resend?: () => FakeReply }) {
  return useFakeApi((request: RecordedRequest) => {
    if (request.method === 'POST' && request.path === 'auth/verify' && answers.verify) {
      return answers.verify()
    }
    if (request.method === 'POST' && request.path === 'auth/resend' && answers.resend) {
      return answers.resend()
    }
    return { status: 404, message: 'غير موجود' }
  })
}

/** The last digit sends the code: no «تأكيد» press. */
async function typeCode(wrapper: VueWrapper, code: string) {
  await wrapper.get('input').setValue(code)
  await flushPromises()
}

function resendButton(wrapper: VueWrapper) {
  return wrapper.get('button[type="button"]')
}

beforeEach(() => localStorage.clear())
afterEach(unmountAll)

describe('OTP screen after registration', () => {
  it('verifies the code, starts the session and shows the under-review screen', async () => {
    const { requests } = useOtpServer({
      verify: () => ({ data: { token: 'jwt-new-trader', user: underReview } }),
    })
    const { wrapper, router } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: { otpToken: 'otp-register-1' },
    })

    await typeCode(wrapper, '1234')

    expect(requests[0]!.body).toEqual({ otp_token: 'otp-register-1', code: '1234' })
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-new-trader')
    expect(router.currentRoute.value.name).toBe('pending-approval')
  })

  it('says when the code is wrong and stays', async () => {
    useOtpServer({ verify: () => ({ status: 400, message: 'الرمز غير صحيح' }) })
    const { wrapper, router } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: { otpToken: 'otp-register-1' },
    })

    await typeCode(wrapper, '0000')

    expect(wrapper.text()).toContain('الكود غير صحيح، حاول مرة أخرى')
    expect(router.currentRoute.value.name).toBe('verify-otp')
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('sends a refused code only once, and again once it is retyped', async () => {
    const { requests } = useOtpServer({
      verify: () => ({ status: 400, message: 'الرمز غير صحيح' }),
    })
    const { wrapper } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: { otpToken: 'otp-register-1' },
    })

    await typeCode(wrapper, '0000')
    const last = wrapper.findAll('input').at(-1)!
    await last.setValue('')
    await flushPromises()

    expect(requests).toHaveLength(1)

    await last.setValue('1')
    await flushPromises()

    expect(requests.map((request) => request.body)).toEqual([
      { otp_token: 'otp-register-1', code: '0000' },
      { otp_token: 'otp-register-1', code: '0001' },
    ])
  })

  it('resends a code and verifies the new one, keeping its token for a reload', async () => {
    const { requests } = useOtpServer({
      resend: () => ({ data: challenge('otp-register-2') }),
      verify: () => ({ data: { token: 'jwt-new-trader', user: underReview } }),
    })
    const { wrapper, router } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: { otpToken: 'otp-register-1' },
    })

    await resendButton(wrapper).trigger('click')
    await flushPromises()

    expect(requests[0]!.body).toEqual({ otp_token: 'otp-register-1' })
    expect(wrapper.text()).toContain('أرسلنا كودا جديدا الي رقم الجوال')
    expect(router.options.history.state.otpToken).toBe('otp-register-2')

    await typeCode(wrapper, '1234')
    expect(requests[1]!.body).toEqual({ otp_token: 'otp-register-2', code: '1234' })
  })

  it('counts down to the resend time the code came with', async () => {
    useOtpServer({})
    const { wrapper } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: {
        otpToken: 'otp-register-1',
        resendAt: new Date(Date.now() + 42_000).toISOString(),
      },
    })

    expect(resendButton(wrapper).text()).toBe('اعادة الارسال بعد 42 ثانية')
    expect(resendButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('waits out the resend cooldown the server gives', async () => {
    useOtpServer({
      resend: () => ({
        status: 429,
        message: 'انتظر 42 ثانية قبل طلب رمز جديد.',
        data: { reason: 'cooldown', retry_after_seconds: 42 },
      }),
    })
    const { wrapper } = await mountAt(VerifyOtpView, {
      name: 'verify-otp',
      state: { otpToken: 'otp-register-1' },
    })

    await resendButton(wrapper).trigger('click')
    await flushPromises()

    expect(resendButton(wrapper).text()).toBe('اعادة الارسال بعد 42 ثانية')
    expect(resendButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('sends a visitor without a code to sign in', async () => {
    useOtpServer({})
    const { router } = await mountAt(VerifyOtpView, '/verify')

    expect(router.currentRoute.value.name).toBe('login')
  })
})
