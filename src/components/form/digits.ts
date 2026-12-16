/**
 * What a digits-only field keeps of `value`: Arabic-Indic (٠–٩) and Persian (۰–۹) digits become
 * Latin ones, anything else is dropped (letters, «#», spaces, dashes), at most `max` digits.
 */
export function onlyDigits(value: string, max?: number): string {
  const digits = value
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/\D/g, '')
  return max === undefined ? digits : digits.slice(0, max)
}
