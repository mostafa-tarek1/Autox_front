import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { BANK_CODES, ibanBankCode } from '@/components/account/banks'
import { fetchBanks } from '@/services/api/bankAccounts'

describe('banks', () => {
  it('reads the bank code from an IBAN, however it is typed', () => {
    expect(ibanBankCode('SA03 8000 0000 6080 1016 7519')).toBe('80')
    expect(ibanBankCode('sa4420000001234567891234')).toBe('20')
    expect(BANK_CODES.alrajhi).toBe('80')
  })

  it("asks the trader's or the supplier's bank list", async () => {
    const { requests } = useFakeApi(() => ({
      data: { banks: [{ code: '80', name: 'مصرف الراجحي' }] },
    }))

    await expect(fetchBanks('trader')).resolves.toEqual([{ code: '80', name: 'مصرف الراجحي' }])
    await fetchBanks('supplier')

    expect(requests.map((request) => request.path)).toEqual([
      'bank-accounts/banks',
      'supplier/bank-accounts/banks',
    ])
  })
})
