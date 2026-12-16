import { latinDigits } from './digits'

/** One part of the domain: letters, digits and dashes, no dash at either end. */
const LABEL = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?'
/** The characters an address may hold before the «@», with single dots between them. */
const ATOM = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+"
const EMAIL = new RegExp(`^${ATOM}(?:\\.${ATOM})*@(?:${LABEL}\\.)+[a-z][a-z0-9-]*[a-z0-9]$`, 'i')

/** An address in Latin letters, with a full domain (`name@example.com`). */
export function isValidEmail(value: string): boolean {
  return EMAIL.test(value.trim())
}

/**
 * What an email field keeps of `value`: Latin letters, digits and signs. Arabic letters and spaces
 * are dropped, and Arabic digits become Latin ones.
 */
export function emailCharacters(value: string): string {
  return latinDigits(value).replace(/[^\x21-\x7E]/g, '')
}
