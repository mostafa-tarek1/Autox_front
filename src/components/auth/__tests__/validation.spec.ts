import { describe, expect, it } from 'vitest'

import { isValidVatNumber } from '@/components/auth/validation'

describe('isValidVatNumber', () => {
  it('accepts 15 digits that start and end with 3', () => {
    expect(isValidVatNumber('300000000000003')).toBe(true)
    expect(isValidVatNumber(' 312345678901233 ')).toBe(true)
  })

  it('rejects other lengths, other first or last digits and letters', () => {
    expect(isValidVatNumber('30000000000003')).toBe(false)
    expect(isValidVatNumber('200000000000003')).toBe(false)
    expect(isValidVatNumber('300000000000004')).toBe(false)
    expect(isValidVatNumber('3000000000A0003')).toBe(false)
  })
})
