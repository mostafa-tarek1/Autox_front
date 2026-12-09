import type { BankAccountValues } from '@/components/account/types'
import type { OtpChallenge } from '@/services/api/auth'
import { api, apiEnvelope, type ApiEnvelope, type ApiSession } from '@/services/api/client'

/**
 * Bank accounts (spec 022 §4): the same calls for the trader (`bank-accounts`) and the supplier
 * (`supplier/bank-accounts`). Every add and edit is confirmed with an SMS code, then waits for the
 * admin; an edit of an approved account waits in `pending_change` while the account keeps working.
 */

export type PayoutScope = 'trader' | 'supplier'

export type BankAccountStatus = 'pending' | 'approved' | 'rejected'

export interface ApiBankAccount {
  id: number
  bank_name: string
  /** In full for its owner only (to copy); every withdrawal reply masks it. */
  iban: string
  iban_masked: string
  account_holder: string
  status: BankAccountStatus
  status_label: string
  is_default: boolean
  rejection_reason: string | null
  pending_change: {
    bank_name: string
    iban: string
    iban_masked: string
    account_holder: string
  } | null
  change_rejection_reason: string | null
  submitted_at: string | null
}

export interface BankAccountList {
  bank_accounts: ApiBankAccount[]
  /** A setting (5): `422 bank_accounts_limit` past it. */
  max: number
}

function base(scope: PayoutScope): string {
  return scope === 'supplier' ? 'supplier/bank-accounts' : 'bank-accounts'
}

/** The supplier's accounts open with the supplier's token only (spec 004): never the trader's. */
function session(scope: PayoutScope): ApiSession {
  return scope === 'supplier' ? 'supplier' : 'trader'
}

/** A Saudi bank: `code` is its code in an IBAN (`SA03 80…` → `80`), `name` in the UI language. */
export interface SaudiBank {
  code: string
  name: string
}

/** The banks the form offers (spec 023 §13); `bank_name` itself stays free text. */
export async function fetchBanks(scope: PayoutScope): Promise<SaudiBank[]> {
  const reply = await api<{ banks: SaudiBank[] }>(`${base(scope)}/banks`, {
    session: session(scope),
  })
  return reply.banks
}

export function fetchBankAccounts(scope: PayoutScope): Promise<BankAccountList> {
  return api<BankAccountList>(base(scope), { session: session(scope) })
}

/** The SMS code an add or an edit needs. */
export function requestBankAccountCode(scope: PayoutScope): Promise<OtpChallenge['verification']> {
  return api<OtpChallenge['verification']>(`${base(scope)}/code`, {
    method: 'POST',
    session: session(scope),
  })
}

function body(values: BankAccountValues, otpToken: string, code: string): Record<string, string> {
  return {
    bank_name: values.bankName,
    iban: values.iban,
    account_holder: values.holder,
    otp_token: otpToken,
    code,
  }
}

/** `400 invalid_code`, `422 bank_accounts_limit`, or validation on the fields. */
export function addBankAccount(
  scope: PayoutScope,
  values: BankAccountValues,
  otpToken: string,
  code: string,
): Promise<ApiEnvelope<BankAccountList>> {
  return apiEnvelope<BankAccountList>(base(scope), {
    method: 'POST',
    body: body(values, otpToken, code),
    session: session(scope),
  })
}

/** `422 nothing_to_change` when the details are the current ones. */
export function updateBankAccount(
  scope: PayoutScope,
  id: number,
  values: BankAccountValues,
  otpToken: string,
  code: string,
): Promise<ApiEnvelope<BankAccountList>> {
  return apiEnvelope<BankAccountList>(`${base(scope)}/${id}`, {
    method: 'PUT',
    body: body(values, otpToken, code),
    session: session(scope),
  })
}

export function deleteBankAccount(
  scope: PayoutScope,
  id: number,
): Promise<ApiEnvelope<BankAccountList>> {
  return apiEnvelope<BankAccountList>(`${base(scope)}/${id}`, {
    method: 'DELETE',
    session: session(scope),
  })
}

/** `422 bank_account_not_approved` for an account the admin has not approved. */
export function setDefaultBankAccount(
  scope: PayoutScope,
  id: number,
): Promise<ApiEnvelope<BankAccountList>> {
  return apiEnvelope<BankAccountList>(`${base(scope)}/${id}/default`, {
    method: 'POST',
    session: session(scope),
  })
}
