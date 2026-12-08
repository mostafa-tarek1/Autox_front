import type { LocalizedText } from '@/composables/useLocalizedText'
import { bankNames, type BankId } from '@/mocks/names'

/**
 * Saudi banks offered in the bank account form. The API stores the bank name as text
 * (`bank_name`): the form sends the Arabic name, and a stored name is shown in the UI language when
 * it is one of these banks, as typed otherwise.
 */
export const saudiBanks: Array<{ id: BankId; name: Exclude<LocalizedText, string> }> = (
  Object.keys(bankNames) as BankId[]
).map((id) => ({ id, name: bankNames[id] }))

/** Each bank's code in an IBAN, as the API's bank list gives it. */
export const BANK_CODES: Readonly<Record<BankId, string>> = {
  snb: '10',
  alrajhi: '80',
  riyad: '20',
  sab: '45',
  anb: '30',
  alinma: '05',
  albilad: '15',
  aljazira: '60',
}

/** The bank code in a Saudi IBAN: its 5th and 6th characters. */
export function ibanBankCode(iban: string): string {
  return iban.replace(/\s/g, '').toUpperCase().slice(4, 6)
}

/** The bank whose name (in any language) is `name`. */
export function findBank(name: string): (typeof saudiBanks)[number] | undefined {
  const wanted = name.trim()
  return saudiBanks.find((bank) => Object.values(bank.name).includes(wanted))
}

/** `bank_name` in the UI language when it is a known bank. */
export function bankLabel(name: string, localized: (text: LocalizedText) => string): string {
  const bank = findBank(name)
  return bank ? localized(bank.name) : name
}
