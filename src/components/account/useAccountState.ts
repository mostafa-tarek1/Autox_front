import { reactive } from 'vue'

import {
  ADDRESS_LIMIT,
  BANK_ACCOUNT_LIMIT,
  accountProfile,
  bankAccounts,
  companyInfo,
  traderAddresses,
  walletBalances,
  type AccountProfile,
  type BankAccount,
  type CompanyInfo,
  type TraderAddress,
  type TraderAddressValues,
} from '@/mocks/account'

interface AccountState {
  profile: AccountProfile
  company: CompanyInfo
  /** The trader's shipping addresses, one of them the default; none yet for a new trader. */
  addresses: TraderAddress[]
  bankAccounts: BankAccount[]
  wallet: typeof walletBalances
}

export type BankAccountValues = Pick<BankAccount, 'bankId' | 'beneficiary' | 'iban'>

/**
 * In-memory account state of the supplier dashboard (still on mock data until it is wired). The
 * trader's account pages read the API (`services/api/account.ts`, `bankAccounts.ts`, `wallet.ts`).
 */
const state = reactive<AccountState>({
  profile: structuredClone(accountProfile),
  company: structuredClone(companyInfo),
  addresses: structuredClone(traderAddresses),
  bankAccounts: structuredClone(bankAccounts),
  wallet: { ...walletBalances },
})

let nextBankAccountId = state.bankAccounts.length + 1
let nextAddressId = state.addresses.length + 1

/** The address the cart delivers to, or nothing while the trader has no address. */
export function defaultAddress(addresses: TraderAddress[]): TraderAddress | undefined {
  return addresses.find((address) => address.isDefault)
}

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

  /**
   * Edits the address `id`, or adds a new one; the first address becomes the default. Past
   * `ADDRESS_LIMIT` nothing is added (the API answers `422`).
   */
  function saveAddress(values: TraderAddressValues, id?: string): void {
    const existing = id ? state.addresses.find((address) => address.id === id) : undefined
    if (existing) {
      Object.assign(existing, values)
      return
    }
    if (state.addresses.length >= ADDRESS_LIMIT) {
      return
    }
    state.addresses.push({
      id: `address-${nextAddressId++}`,
      ...values,
      isDefault: state.addresses.length === 0,
    })
  }

  /**
   * Deletes an address (C-283). When it was the default, the most recently added one left takes
   * over; with none left the cart asks for an address again.
   */
  function removeAddress(id: string): void {
    const removed = state.addresses.find((address) => address.id === id)
    if (!removed) {
      return
    }
    state.addresses = state.addresses.filter((address) => address.id !== id)
    const latest = state.addresses.at(-1)
    if (removed.isDefault && latest) {
      latest.isDefault = true
    }
  }

  function setDefaultAddress(id: string): void {
    if (!state.addresses.some((address) => address.id === id)) {
      return
    }
    for (const address of state.addresses) {
      address.isDefault = address.id === id
    }
  }

  /**
   * Every new account and every edit goes to the admin first (C-257, spec 022):
   * - a new account is «قيد المراجعة» and cannot be used or made the default yet;
   * - an edit of an approved account waits as `pendingChange`, while the account keeps its current
   *   details, stays usable and keeps its default until the admin approves the edit; a rejection
   *   of an earlier edit is cleared;
   * - an edit of an account under review or rejected sends the new details for review again.
   * Past `BANK_ACCOUNT_LIMIT` nothing is added (the API answers `422 bank_accounts_limit`).
   */
  function saveBankAccount(values: BankAccountValues, id?: string): void {
    const existing = id ? state.bankAccounts.find((account) => account.id === id) : undefined
    if (existing?.status === 'approved') {
      existing.pendingChange = { ...values }
      delete existing.changeRejectionReason
    } else if (existing) {
      Object.assign(existing, values, { status: 'pending' })
      delete existing.rejectionReason
    } else if (state.bankAccounts.length < BANK_ACCOUNT_LIMIT) {
      state.bankAccounts.push({
        id: `bank-${nextBankAccountId++}`,
        ...values,
        status: 'pending',
        isDefault: false,
      })
    }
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
    removeAddress,
    setDefaultAddress,
    saveBankAccount,
    removeBankAccount,
    setDefaultBankAccount,
  }
}
