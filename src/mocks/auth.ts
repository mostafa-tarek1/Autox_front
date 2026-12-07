/**
 * Mock code check for the screens not wired to the API yet (the OTP dialog that guards a
 * sensitive change, the supplier PIN). Sign-in and registration use the API
 * (src/services/api/auth.ts).
 */

/** Code the mock rejects, so the error state can be previewed. */
export const MOCK_INVALID_OTP = '0000'

const LATENCY_MS = 700

function delay(ms = LATENCY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function verifyOtp(_phone: string, code: string): Promise<{ valid: boolean }> {
  await delay()
  return { valid: code !== MOCK_INVALID_OTP }
}
