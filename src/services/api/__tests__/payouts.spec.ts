import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { addBankAccount, fetchBankAccounts, updateBankAccount } from '@/services/api/bankAccounts'
import { requestWithdrawal } from '@/services/api/wallet'

const values = { bankName: 'مصرف الراجحي', holder: 'مؤسسة النور', iban: 'SA0380000000608010167519' }

describe('bank accounts and withdrawals API', () => {
  it('uses the trader or the supplier prefix for the same calls', async () => {
    const { requests } = useFakeApi(() => ({ data: { bank_accounts: [], max: 5 } }))

    await fetchBankAccounts('trader')
    await fetchBankAccounts('supplier')

    expect(requests.map((request) => request.path)).toEqual([
      'bank-accounts',
      'supplier/bank-accounts',
    ])
  })

  it('sends an account with the code that confirms it', async () => {
    const { requests } = useFakeApi(() => ({ status: 201, data: { bank_accounts: [], max: 5 } }))

    await addBankAccount('trader', values, 'otp-token', '1234')
    await updateBankAccount('trader', 4, values, 'otp-token', '5678')

    expect(requests.map((request) => [request.method, request.path, request.body])).toEqual([
      [
        'POST',
        'bank-accounts',
        {
          bank_name: 'مصرف الراجحي',
          iban: 'SA0380000000608010167519',
          account_holder: 'مؤسسة النور',
          otp_token: 'otp-token',
          code: '1234',
        },
      ],
      [
        'PUT',
        'bank-accounts/4',
        {
          bank_name: 'مصرف الراجحي',
          iban: 'SA0380000000608010167519',
          account_holder: 'مؤسسة النور',
          otp_token: 'otp-token',
          code: '5678',
        },
      ],
    ])
  })

  it('requests a withdrawal to a chosen account, never with an IBAN', async () => {
    const { requests } = useFakeApi(() => ({
      status: 201,
      message: 'استلمنا طلب السحب، والمبلغ محجوز حتى يتم التحويل.',
      data: {},
    }))

    const reply = await requestWithdrawal({
      amount: '250.5',
      bank_account_id: 4,
      otp_token: 'otp-token',
      code: '1234',
    })

    expect(reply.message).toBe('استلمنا طلب السحب، والمبلغ محجوز حتى يتم التحويل.')
    expect(requests[0]?.body).toEqual({
      amount: '250.5',
      bank_account_id: 4,
      otp_token: 'otp-token',
      code: '1234',
    })
  })
})
