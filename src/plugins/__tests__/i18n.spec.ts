import { afterEach, describe, expect, it } from 'vitest'

import { applyStoredLocale, i18n, LOCALE_STORAGE_KEY, requestLocale } from '@/plugins/i18n'

describe('requestLocale', () => {
  afterEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY)
    i18n.global.locale.value = 'ar'
  })

  it('sends the stored language before it is applied, then follows the UI language', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en')

    // The Arabic first render is still hydrating: requests already go out in English.
    expect(i18n.global.locale.value).toBe('ar')
    expect(requestLocale()).toBe('en')

    applyStoredLocale()
    expect(i18n.global.locale.value).toBe('en')
    expect(requestLocale()).toBe('en')

    // A later switch from the header is what counts, whatever is stored.
    i18n.global.locale.value = 'ur'
    expect(requestLocale()).toBe('ur')
  })
})
