/** Arabic-Indic (٠–٩) and Persian (۰–۹) digits as Latin ones; the rest of `value` as it is. */
export function latinDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
}

/**
 * What a digits-only field keeps of `value`: Arabic and Persian digits become Latin ones, anything
 * else is dropped (letters, «#», spaces, dashes), at most `max` digits.
 */
export function onlyDigits(value: string, max?: number): string {
  const digits = latinDigits(value).replace(/\D/g, '')
  return max === undefined ? digits : digits.slice(0, max)
}
