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

describe('plurals', () => {
  afterEach(() => {
    i18n.global.locale.value = 'ar'
  })

  const { t } = i18n.global

  it('counts pieces and offers in Arabic: 1, 2, 3–10, 11–99 and 100 up', () => {
    expect([1, 2, 3, 10, 11, 99, 100, 103].map((count) => t('orders.pieces', count))).toEqual([
      'قطعة واحدة',
      'قطعتان',
      '3 قطع',
      '10 قطع',
      '11 قطعة',
      '99 قطعة',
      '100 قطعة',
      '103 قطع',
    ])
    expect([1, 2, 5, 12].map((count) => t('quotes.offersSubmitted', count))).toEqual([
      'تم تقديم عرض واحد',
      'تم تقديم عرضين',
      'تم تقديم 5 عروض',
      'تم تقديم 12 عرضًا',
    ])
    // The named count picks the form too, as the quote cards pass it.
    expect(t('quotes.offersCount', { count: 1 })).toBe('عرض واحد مقدم')
    expect(t('quotes.offersCount', { count: 4 })).toBe('4 عروض مقدمة')
  })

  it('keeps the singular and plural of English and Urdu', () => {
    i18n.global.locale.value = 'en'
    expect([1, 3].map((count) => t('orders.pieces', count))).toEqual(['1 pc', '3 pcs'])
    expect(t('quotes.offersSubmitted', { count: 1 })).toBe('1 offer received')
    i18n.global.locale.value = 'ur'
    expect([1, 3].map((count) => t('orders.pieces', count))).toEqual(['1 پرزہ', '3 پرزے'])
    expect(t('quotes.offersCount', { count: 2 })).toBe('2 آفرز جمع ہوئیں')
  })
})
