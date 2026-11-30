import { reactive } from 'vue'

import {
  accountProfile,
  bankAccounts,
  companyInfo,
  traderAddress,
  walletBalances,
  type AccountProfile,
  type BankAccount,
  type CompanyInfo,
  type TraderAddress,
} from '@/mocks/account'

interface AccountState {
  profile: AccountProfile
  company: CompanyInfo
  /** The trader has one delivery address, or none yet. */
  address: TraderAddress | null
  bankAccounts: BankAccount[]
  wallet: typeof walletBalances
}

export type BankAccountValues = Pick<BankAccount, 'bankId' | 'beneficiary' | 'iban'>

/**
 * In-memory account state shared by the account pages during the UI phase. Swap for API-backed
 * store actions when the backend is wired; the components only rely on this shape.
 */
const state = reactive<AccountState>({
  profile: structuredClone(accountProfile),
  company: structuredClone(companyInfo),
  address: structuredClone(traderAddress),
  bankAccounts: structuredClone(bankAccounts),
  wallet: { ...walletBalances },
})

let nextBankAccountId = state.bankAccounts.length + 1

/** Accounts the admin approved: the only ones a default or a withdrawal can use. */
export function approvedBankAccounts(accounts: BankAccount[]): BankAccount[] {
  return accounts.filter((account) => account.status === 'approved')
}

/** Keeps exactly one default among the approved accounts, falling back to the first of them. */
function ensureDefault(accounts: BankAccount[]): void {
  const approved = approvedBankAccounts(accounts)
  if (approved.some((account) => account.isDefault)) {
    return
  }
  const first = approved[0]
  if (first) {
    first.isDefault = true
  }
}

export function useAccountState() {
  function updateProfile(changes: Partial<AccountProfile>): void {
    Object.assign(state.profile, changes)
  }

  function updateCompany(changes: Partial<CompanyInfo>): void {
    Object.assign(state.company, changes)
  }

  function saveAddress(address: TraderAddress): void {
    state.address = { ...address }
  }

  /** A new or edited account goes back to the admin's review and cannot stay the default. */
  function saveBankAccount(values: BankAccountValues, id?: string): void {
    const existing = id ? state.bankAccounts.find((account) => account.id === id) : undefined
    if (existing) {
      Object.assign(existing, values, { status: 'pending', isDefault: false })
    } else {
      state.bankAccounts.push({
        id: `bank-${nextBankAccountId++}`,
        ...values,
        status: 'pending',
        isDefault: false,
      })
    }
    ensureDefault(state.bankAccounts)
  }

  function removeBankAccount(id: string): void {
    state.bankAccounts = state.bankAccounts.filter((account) => account.id !== id)
    ensureDefault(state.bankAccounts)
  }

  function setDefaultBankAccount(id: string): void {
    const target = state.bankAccounts.find((account) => account.id === id)
    if (target?.status !== 'approved') {
      return
    }
    for (const account of state.bankAccounts) {
      account.isDefault = account.id === id
    }
  }

  return {
    state,
    updateProfile,
    updateCompany,
    saveAddress,
    saveBankAccount,
    removeBankAccount,
    setDefaultBankAccount,
  }
}
