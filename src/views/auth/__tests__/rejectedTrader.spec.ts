import { describe, expect, it } from 'vitest'

import {
  MOCK_ACCOUNT_PHONES,
  MOCK_RESUBMISSION_OPEN_PHONE,
  canResubmit,
  registerTrader,
  rejectedApplication,
  resubmitApplication,
} from '@/mocks/auth'

describe('rejected trader (spec 022)', () => {
  it('refuses to register a number whose application was rejected', async () => {
    const result = await registerTrader({
      ...rejectedApplication,
      phone: MOCK_ACCOUNT_PHONES.rejected,
      documents: {},
    })

    expect(result).toEqual({ status: 'accountRejected' })
  })

  it('resubmits only once the admin opened it, and only once', async () => {
    const payload = { ...rejectedApplication, documents: {} }

    expect(canResubmit(MOCK_ACCOUNT_PHONES.rejected)).toBe(false)
    expect(await resubmitApplication(MOCK_ACCOUNT_PHONES.rejected, payload)).toEqual({
      status: 'resubmissionClosed',
    })
    expect(await resubmitApplication(MOCK_RESUBMISSION_OPEN_PHONE, payload)).toEqual({
      status: 'underReview',
    })
    expect(canResubmit(MOCK_RESUBMISSION_OPEN_PHONE)).toBe(false)
  })
})
