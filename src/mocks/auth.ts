/**
 * Mock auth service for the UI phase. Each call simulates network latency; replace the bodies
 * with API calls once the backend endpoints are wired.
 */
import type { LocalizedText } from '@/composables/useLocalizedText'

export type AuthFlow = 'login' | 'register'

/** Documents a trader attaches when registering. */
export type RegistrationDocumentKey = 'commercialRegister' | 'taxRegister' | 'nationalAddress'

export interface RegistrationDocument {
  key: RegistrationDocumentKey
  required: boolean
}

/**
 * Which documents registration asks for and whether each is required: the API returns this list
 * (the admin can make one optional). Default: all three required, in the design's order.
 */
export const registrationDocuments: RegistrationDocument[] = [
  { key: 'commercialRegister', required: true },
  { key: 'taxRegister', required: true },
  { key: 'nationalAddress', required: true },
]

/** Registration has no address: the trader adds one later (the cart asks for it). */
export interface RegistrationPayload {
  fullName: string
  phone: string
  email: string
  companyName: string
  unifiedNumber: string
  /** `vat_number`: 15 digits starting and ending with 3. */
  vatNumber: string
  documents: Partial<Record<RegistrationDocumentKey, File>>
}

/** Code the mock rejects, so the error state can be previewed. */
export const MOCK_INVALID_OTP = '0000'

/**
 * Where a signed-in trader ends up. `unregistered` stops at the login form ("هذا الرقم غير مسجل
 * لدينا"); `rejected` and `suspended` open their own screens after the OTP.
 */
export type AccountStatus = 'active' | 'unregistered' | 'rejected' | 'suspended'

/** Mobile numbers (without +966) the mock maps to each non-active state, for previewing them. */
export const MOCK_ACCOUNT_PHONES: Record<Exclude<AccountStatus, 'active'>, string> = {
  unregistered: '500000000',
  rejected: '511111111',
  suspended: '522222222',
}

export function accountStatus(phone: string): AccountStatus {
  const match = Object.entries(MOCK_ACCOUNT_PHONES).find(([, value]) => value === phone)
  return (match?.[0] as AccountStatus | undefined) ?? 'active'
}

/**
 * Why the admin rejected the registration: one free-text reason (Figma 1292:12207). A rejected
 * trader cannot register again with the same details and contacts the administration instead.
 */
export const rejectionReason: LocalizedText = {
  ar: 'السجل التجاري غير صحيح',
  en: 'The commercial register is not valid',
  ur: 'کمرشل رجسٹر درست نہیں ہے',
}

const LATENCY_MS = 700

function delay(ms = LATENCY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function requestLoginOtp(
  phone: string,
): Promise<{ phone: string; registered: boolean }> {
  await delay()
  return { phone, registered: accountStatus(phone) !== 'unregistered' }
}

export async function registerTrader(payload: RegistrationPayload): Promise<{ phone: string }> {
  await delay()
  return { phone: payload.phone }
}

export async function verifyOtp(_phone: string, code: string): Promise<{ valid: boolean }> {
  await delay()
  return { valid: code !== MOCK_INVALID_OTP }
}
