import { describe, expect, it } from 'vitest'

import { isValidCommercialRegister, isValidVatNumber } from '@/components/auth/validation'

describe('isValidCommercialRegister', () => {
  it('accepts 10 digits, with the spaces and dashes the server ignores', () => {
    expect(isValidCommercialRegister('1010123456')).toBe(true)
    expect(isValidCommercialRegister('7001234567')).toBe(true)
    expect(isValidCommercialRegister(' 1010-123 456 ')).toBe(true)
  })

  it('rejects other lengths and letters', () => {
    expect(isValidCommercialRegister('101012345')).toBe(false)
    expect(isValidCommercialRegister('10101234567')).toBe(false)
    expect(isValidCommercialRegister('10101234A6')).toBe(false)
  })
})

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
