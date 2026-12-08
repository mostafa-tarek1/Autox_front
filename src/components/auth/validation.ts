/** Saudi mobile numbers without the +966 prefix: 9 digits starting with 5. */
export function isValidSaudiMobile(value: string): boolean {
  return /^5\d{8}$/.test(value)
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

/** Commercial register number (`commercial_register`): 10 digits; spaces and dashes are ignored. */
export function isValidCommercialRegister(value: string): boolean {
  return /^\d{10}$/.test(value.replace(/[\s-]/g, ''))
}

/** Saudi unified number (الرقم الموحد): 10 digits starting with 7; spaces and dashes are dropped. */
export function isValidUnifiedNumber(value: string): boolean {
  return /^7\d{9}$/.test(value.replace(/[\s-]/g, ''))
}

/** VAT number (الرقم الضريبي, `vat_number`): 15 digits, starting and ending with 3. */
export function isValidVatNumber(value: string): boolean {
  return /^3\d{13}3$/.test(value.trim())
}
