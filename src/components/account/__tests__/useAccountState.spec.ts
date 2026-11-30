import { describe, expect, it } from 'vitest'

import { approvedBankAccounts, useAccountState } from '@/components/account/useAccountState'

const values = { bankId: 'alinma', beneficiary: 'شركة الاختبار', iban: 'SA0380000000608010167519' }

describe('useAccountState bank accounts', () => {
  it('sends a new account for review and keeps it out of the approved ones', () => {
    const { state, saveBankAccount } = useAccountState()
    saveBankAccount(values)
    const added = state.bankAccounts.at(-1)!

    expect(added).toMatchObject({ status: 'pending', isDefault: false })
    expect(approvedBankAccounts(state.bankAccounts)).not.toContain(added)
  })

  it('picks the default among approved accounts only', () => {
    const { state, setDefaultBankAccount } = useAccountState()
    const pending = state.bankAccounts.find((account) => account.status === 'pending')!
    const approved = approvedBankAccounts(state.bankAccounts)[1]!

    setDefaultBankAccount(pending.id)
    expect(pending.isDefault).toBe(false)
    setDefaultBankAccount(approved.id)
    expect(state.bankAccounts.filter((account) => account.isDefault)).toEqual([approved])
  })

  it('sends an edited default account back to review and moves the default', () => {
    const { state, saveBankAccount } = useAccountState()
    const current = state.bankAccounts.find((account) => account.isDefault)!
    saveBankAccount(values, current.id)

    expect(current).toMatchObject({ status: 'pending', isDefault: false })
    const defaults = state.bankAccounts.filter((account) => account.isDefault)
    expect(defaults).toHaveLength(1)
    expect(defaults[0]!.status).toBe('approved')
  })
})

describe('useAccountState address', () => {
  it('keeps one address: a city id and the composed text', () => {
    const { state, saveAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    saveAddress({ cityId: 'jeddah', address: 'جدة, حي الروضة' })

    expect(state.address).toEqual({ cityId: 'jeddah', address: 'جدة, حي الروضة' })
  })
})
