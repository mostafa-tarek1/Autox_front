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

/**
 * A rejected account whose resubmission the admin opened (the API's `can_resubmit`): it signs in
 * to the rejected screen like `rejected`, which then offers «اعادة التقديم».
 */
export const MOCK_RESUBMISSION_OPEN_PHONE = '533333333'

/** Phones that already used their one resubmission (`can_resubmit` turns false after it). */
const resubmittedPhones = new Set<string>()

export function accountStatus(phone: string): AccountStatus {
  if (phone === MOCK_RESUBMISSION_OPEN_PHONE) {
    return 'rejected'
  }
  const match = Object.entries(MOCK_ACCOUNT_PHONES).find(([, value]) => value === phone)
  return (match?.[0] as AccountStatus | undefined) ?? 'active'
}

/** The API's `can_resubmit`: rejected, opened by the admin, and not resubmitted yet. */
export function canResubmit(phone: string | null | undefined): boolean {
  return phone === MOCK_RESUBMISSION_OPEN_PHONE && !resubmittedPhones.has(phone)
}

/**
 * What the rejected application held, prefilled when the trader resubmits it. The documents stay
 * on file: only the ones sent again replace them.
 */
export const rejectedApplication: Omit<RegistrationPayload, 'phone' | 'documents'> = {
  fullName: 'فهد العتيبي',
  email: 'fahad@example.com',
  companyName: 'مؤسسة النور لقطع الغيار',
  unifiedNumber: '7001234567',
  vatNumber: '300000000000003',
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

/**
 * `POST traders/register`. A number whose application was rejected cannot register again: `409
 * account_rejected` («تواصل مع الدعم لأن طلبك رُفض.»).
 */
export async function registerTrader(
  payload: RegistrationPayload,
): Promise<{ status: 'sent'; phone: string } | { status: 'accountRejected' }> {
  await delay()
  if (accountStatus(payload.phone) === 'rejected') {
    return { status: 'accountRejected' }
  }
  return { status: 'sent', phone: payload.phone }
}

/**
 * `POST traders/me/resubmit`: the registration fields without the phone, the documents optional.
 * Only once the admin opened it (`403 resubmission_closed` otherwise); the account goes back under
 * review and `can_resubmit` turns false.
 */
export async function resubmitApplication(
  phone: string,
  _payload: Omit<RegistrationPayload, 'phone'>,
): Promise<{ status: 'underReview' } | { status: 'resubmissionClosed' }> {
  await delay()
  if (!canResubmit(phone)) {
    return { status: 'resubmissionClosed' }
  }
  resubmittedPhones.add(phone)
  return { status: 'underReview' }
}

export async function verifyOtp(_phone: string, code: string): Promise<{ valid: boolean }> {
  await delay()
  return { valid: code !== MOCK_INVALID_OTP }
}
