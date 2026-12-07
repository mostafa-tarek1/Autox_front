import { beforeEach, describe, expect, it } from 'vitest'

import { MAX_PIN_ATTEMPTS, useSupplierPin } from '@/components/dashboard/finance/useSupplierPin'
import { MOCK_INVALID_OTP } from '@/mocks/auth'
import { MOCK_INVALID_PIN } from '@/mocks/dashboard'

describe('useSupplierPin', () => {
  beforeEach(() => {
    useSupplierPin().changePin('5644')
  })

  it('locks every link after too many wrong PINs, even for the right one', () => {
    const pin = useSupplierPin()
    for (let attempt = 1; attempt < MAX_PIN_ATTEMPTS; attempt++) {
      expect(pin.verifyPin(MOCK_INVALID_PIN)).toBe('wrong')
    }

    expect(pin.verifyPin(MOCK_INVALID_PIN)).toBe('locked')
    expect(pin.verifyPin('5644')).toBe('locked')
  })

  it('unlocks the links once the PIN is changed from the profile', () => {
    const pin = useSupplierPin()
    pin.preview('locked')
    pin.changePin('2846')

    expect(pin.isLocked.value).toBe(false)
    expect(pin.verifyPin('2846')).toBe('opened')
  })

  it('lets a supplier without a PIN choose one with the SMS code, once', () => {
    const pin = useSupplierPin()
    pin.preview('new')

    expect(pin.choosePin(MOCK_INVALID_OTP, '2846')).toBe('wrongCode')
    expect(pin.choosePin('1234', '2846')).toBe('opened')
    expect(pin.state.pin).toBe('2846')
    expect(pin.choosePin('1234', '9999')).toBe('alreadySet')
  })
})
