import { beforeEach, describe, expect, it } from 'vitest'

import {
  approvedBankAccounts,
  defaultAddress,
  useAccountState,
} from '@/components/account/useAccountState'
import { ADDRESS_LIMIT, BANK_ACCOUNT_LIMIT } from '@/mocks/account'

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

  it('keeps an approved account in force while its edit waits for review', () => {
    const { state, saveBankAccount } = useAccountState()
    const current = state.bankAccounts.find((account) => account.isDefault)!
    const { iban } = current
    saveBankAccount(values, current.id)

    expect(current).toMatchObject({ status: 'approved', isDefault: true, iban })
    expect(current.pendingChange).toEqual(values)
    expect(approvedBankAccounts(state.bankAccounts)).toContain(current)
  })

  it('updates an account still under review in place', () => {
    const { state, saveBankAccount } = useAccountState()
    const pending = state.bankAccounts.find((account) => account.status === 'pending')!
    saveBankAccount({ ...values, iban: 'SA4420000001234567891234' }, pending.id)

    expect(pending).toMatchObject({ status: 'pending', iban: 'SA4420000001234567891234' })
    expect(pending.pendingChange).toBeUndefined()
  })
})

describe('useAccountState bank account review (spec 022)', () => {
  it('sends a rejected account for review again when it is edited', () => {
    const { state, saveBankAccount } = useAccountState()
    const rejected = state.bankAccounts.find((account) => account.status === 'rejected')!
    saveBankAccount(values, rejected.id)

    expect(rejected).toMatchObject({ status: 'pending', iban: values.iban })
    expect(rejected.rejectionReason).toBeUndefined()
  })

  it('clears a rejected edit once the approved account is edited again', () => {
    const { state, saveBankAccount } = useAccountState()
    const approved = approvedBankAccounts(state.bankAccounts)[0]!
    approved.changeRejectionReason = { ar: 'سبب', en: 'Reason', ur: 'وجہ' }
    saveBankAccount(values, approved.id)

    expect(approved.changeRejectionReason).toBeUndefined()
    expect(approved).toMatchObject({ status: 'approved', pendingChange: values })
  })

  it('adds no account past the limit', () => {
    const { state, saveBankAccount } = useAccountState()
    while (state.bankAccounts.length < BANK_ACCOUNT_LIMIT) {
      saveBankAccount(values)
    }
    saveBankAccount(values)

    expect(state.bankAccounts).toHaveLength(BANK_ACCOUNT_LIMIT)
  })
})

describe('useAccountState addresses', () => {
  beforeEach(() => {
    useAccountState().state.addresses = []
  })

  it('makes the first address the default and adds the next ones beside it', () => {
    const { state, saveAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    saveAddress({ cityId: 'jeddah', address: 'جدة, حي الروضة' })

    expect(state.addresses.map(({ address, isDefault }) => [address, isDefault])).toEqual([
      ['الرياض, حي النرجس', true],
      ['جدة, حي الروضة', false],
    ])
    expect(defaultAddress(state.addresses)?.cityId).toBe('riyadh')
  })

  it('keeps exactly one default when another address is picked', () => {
    const { state, saveAddress, setDefaultAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    saveAddress({ cityId: 'jeddah', address: 'جدة, حي الروضة' })
    setDefaultAddress(state.addresses[1]!.id)

    expect(state.addresses.filter((address) => address.isDefault)).toEqual([state.addresses[1]])
  })

  it('edits an address in place without touching the default', () => {
    const { state, saveAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    const first = state.addresses[0]!
    saveAddress({ cityId: 'dammam', address: 'الدمام, حي الشاطئ' }, first.id)

    expect(state.addresses).toHaveLength(1)
    expect(first).toMatchObject({ cityId: 'dammam', address: 'الدمام, حي الشاطئ', isDefault: true })
  })

  it('hands the default to the latest address left when the default is deleted', () => {
    const { state, saveAddress, removeAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    saveAddress({ cityId: 'jeddah', address: 'جدة, حي الروضة' })
    saveAddress({ cityId: 'dammam', address: 'الدمام, حي الشاطئ' })
    removeAddress(state.addresses[0]!.id)

    expect(state.addresses.map(({ cityId, isDefault }) => [cityId, isDefault])).toEqual([
      ['jeddah', false],
      ['dammam', true],
    ])
  })

  it('leaves no default once the last address is deleted', () => {
    const { state, saveAddress, removeAddress } = useAccountState()
    saveAddress({ cityId: 'riyadh', address: 'الرياض, حي النرجس' })
    removeAddress(state.addresses[0]!.id)

    expect(defaultAddress(state.addresses)).toBeUndefined()
  })

  it('adds no address past the limit', () => {
    const { state, saveAddress } = useAccountState()
    for (let index = 0; index <= ADDRESS_LIMIT; index++) {
      saveAddress({ cityId: 'riyadh', address: `الرياض, مبنى ${index}` })
    }

    expect(state.addresses).toHaveLength(ADDRESS_LIMIT)
  })
})
