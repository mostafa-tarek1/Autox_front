import { latinDigits } from '@/components/form/digits'
import { isValidEmail } from '@/components/form/email'

/**
 * Field validators for the account forms. Each returns an i18n key (with optional params)
 * describing the problem, or `null` when the value is valid.
 */
export interface ValidationError {
  key: string
  params?: Record<string, number>
}

export type Validator = (value: string) => ValidationError | null

export const required: Validator = (value) =>
  value.trim() ? null : { key: 'account.validation.required' }

export function minLength(min: number): Validator {
  return (value) =>
    value.trim().length >= min ? null : { key: 'account.validation.minLength', params: { min } }
}

/** Saudi mobile: 05 followed by 8 digits (spaces allowed while typing). */
export const saudiMobile: Validator = (value) =>
  /^05\d{8}$/.test(value.replace(/\s/g, '')) ? null : { key: 'account.validation.phone' }

export const email: Validator = (value) =>
  isValidEmail(value) ? null : { key: 'account.validation.email' }

export function digits(length: number): Validator {
  return (value) =>
    new RegExp(`^\\d{${length}}$`).test(value.trim())
      ? null
      : { key: 'account.validation.digits', params: { length } }
}

/** Saudi VAT registration number: 15 digits, starts and ends with 3. */
export const vatNumber: Validator = (value) =>
  /^3\d{13}3$/.test(value.trim()) ? null : { key: 'account.validation.taxNumber' }

/** Saudi unified (700) number: 10 digits starting with 7; spaces and dashes are dropped. */
export const unifiedNumber: Validator = (value) =>
  /^7\d{9}$/.test(value.replace(/[\s-]/g, '')) ? null : { key: 'account.validation.unifiedNumber' }

/** Removes the spaces people type or paste into an IBAN and upper-cases it. */
export function normalizeIban(value: string): string {
  return value.replace(/\s/g, '').toUpperCase()
}

/** Groups an IBAN in blocks of four for display: SA00 0000 0000 ... */
export function formatIban(value: string): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, '$1 ')
}

/**
 * What an IBAN field keeps of `value`: Latin letters and digits only (Arabic digits become Latin),
 * 24 at most, upper-case and grouped in fours so it stays readable while typing.
 */
export function ibanInput(value: string): string {
  return formatIban(
    latinDigits(value)
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 24),
  )
}

/** Saudi IBAN: SA followed by 22 digits (spaces allowed). */
export const saudiIban: Validator = (value) =>
  /^SA\d{22}$/.test(normalizeIban(value)) ? null : { key: 'account.validation.iban' }

/** Runs validators in order and returns the first failure. */
/** Checks a value only when one was typed (a field the API takes empty). */
export function optional(validator: Validator): Validator {
  return (value) => (value.trim() ? validator(value) : null)
}

export function validate(value: string, validators: Validator[]): ValidationError | null {
  for (const validator of validators) {
    const error = validator(value)
    if (error) {
      return error
    }
  }
  return null
}
