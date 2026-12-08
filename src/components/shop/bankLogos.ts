import alrajhiLogo from '@/assets/images/shop/bank-alrajhi.webp'

/**
 * Bank logos by the bank code in a Saudi IBAN (its 5th and 6th digits), as the API sends it in
 * `bank.bank_code` (spec 023 §4). Only the banks AutoX receives transfers in.
 */
const LOGOS: Record<string, string> = {
  '80': alrajhiLogo,
}

export function bankLogo(code: string | null | undefined): string | undefined {
  return code ? LOGOS[code] : undefined
}
