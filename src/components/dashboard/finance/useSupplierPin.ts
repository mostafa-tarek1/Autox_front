import { computed, reactive, readonly } from 'vue'

import { MOCK_INVALID_OTP } from '@/mocks/auth'
import { MOCK_INVALID_PIN, supplierPin } from '@/mocks/dashboard'

/** The supplier's PIN is exactly 4 digits (the API's `pin_length`). */
export const PIN_LENGTH = 4

/** Wrong tries across all the supplier's WhatsApp links before they all lock (a setting, 10). */
export const MAX_PIN_ATTEMPTS = 10

/** Opening a WhatsApp link with the PIN: opened, wrong (`400`), or locked (`423 link_locked`). */
export type PinCheck = 'opened' | 'wrong' | 'locked'

/**
 * Choosing the PIN on a link the first time (`code` + `new_pin`): opened, a wrong SMS code, the PIN
 * chosen meanwhile on another link (`409 pin_already_set`), or locked.
 */
export type PinChoice = 'opened' | 'wrongCode' | 'alreadySet' | 'locked'

/** What the PIN screen can be put in to preview it (`?preview=` on that screen, mock only). */
export type PinPreview = 'new' | 'locked'

const state = reactive<{ pin: string | null; failedAttempts: number }>({
  pin: supplierPin,
  failedAttempts: 0,
})

/**
 * The supplier's PIN for its WhatsApp links (spec 022, C-258/C-281/C-282), shared by the profile
 * card and the links' PIN screen. Mock rules until the API is wired: `MOCK_INVALID_PIN` and
 * `MOCK_INVALID_OTP` are the wrong answers. Every wrong try counts against all the links; at
 * `MAX_PIN_ATTEMPTS` they lock until the supplier changes the PIN from its profile.
 */
export function useSupplierPin() {
  const isLocked = computed(() => state.failedAttempts >= MAX_PIN_ATTEMPTS)
  const hasPin = computed(() => state.pin !== null)

  function countWrongTry(): void {
    state.failedAttempts += 1
  }

  function verifyPin(pin: string): PinCheck {
    if (isLocked.value) {
      return 'locked'
    }
    if (pin === MOCK_INVALID_PIN) {
      countWrongTry()
      return isLocked.value ? 'locked' : 'wrong'
    }
    return 'opened'
  }

  function choosePin(code: string, newPin: string): PinChoice {
    if (isLocked.value) {
      return 'locked'
    }
    if (state.pin !== null) {
      return 'alreadySet'
    }
    if (code === MOCK_INVALID_OTP) {
      countWrongTry()
      return isLocked.value ? 'locked' : 'wrongCode'
    }
    state.pin = newPin
    return 'opened'
  }

  /** From the profile, after the SMS code: saves the PIN and unlocks the links. */
  function changePin(newPin: string): void {
    state.pin = newPin
    state.failedAttempts = 0
  }

  /** Mock only: puts the PIN in a state the screen should be previewed in. */
  function preview(target: PinPreview): void {
    if (target === 'new') {
      state.pin = null
      state.failedAttempts = 0
    } else {
      state.failedAttempts = MAX_PIN_ATTEMPTS
    }
  }

  return {
    state: readonly(state),
    isLocked,
    hasPin,
    verifyPin,
    choosePin,
    changePin,
    preview,
  }
}
