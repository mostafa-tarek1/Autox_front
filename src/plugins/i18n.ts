import { createI18n, type PluralizationRule } from 'vue-i18n'

import arCommon from '@/locales/ar/common.json'

export type MessageSchema = typeof arCommon
export type AppLocale = 'ar' | 'en' | 'ur'

export const SUPPORTED_LOCALES: readonly AppLocale[] = ['ar', 'en', 'ur']
export const DEFAULT_LOCALE: AppLocale = 'ar'
export const LOCALE_STORAGE_KEY = 'autox.locale'

const RTL_LOCALES: readonly AppLocale[] = ['ar', 'ur']

/**
 * Messages are split per feature (locales/<locale>/<feature>.json) so screens can be built in
 * parallel without editing one shared file. Every file of a locale is merged at build time.
 */
const files = import.meta.glob<Record<string, unknown>>('@/locales/*/*.json', {
  eager: true,
  import: 'default',
})

type Messages = Record<string, unknown>

function isPlainObject(value: unknown): value is Messages {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Deep merge so two feature files can both add keys under e.g. `pageTitles`. */
function mergeInto(target: Messages, source: Messages): void {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key]
    if (isPlainObject(existing) && isPlainObject(value)) {
      mergeInto(existing, value)
    } else {
      target[key] = isPlainObject(value) ? structuredClone(value) : value
    }
  }
}

function loadMessages(): Record<AppLocale, Record<string, unknown>> {
  const messages: Record<AppLocale, Record<string, unknown>> = { ar: {}, en: {}, ur: {} }
  for (const [path, content] of Object.entries(files)) {
    const locale = path.split('/').at(-2) as AppLocale
    if (messages[locale]) {
      mergeInto(messages[locale], content)
    }
  }
  return messages
}

export function isSupportedLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && SUPPORTED_LOCALES.includes(value as AppLocale)
}

export function directionFor(locale: AppLocale): 'rtl' | 'ltr' {
  return RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr'
}

/** The locale the visitor picked last time (browser only; Arabic on the server). */
export function readStoredLocale(): AppLocale {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY)
    return isSupportedLocale(stored) ? stored : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

const arabicCategories = new Intl.PluralRules('ar')
/** The forms of an Arabic plural message; any other count (0, 11–99, 100 up) takes the last. */
const ARABIC_FORMS: readonly Intl.LDMLPluralRule[] = ['one', 'two', 'few']

/**
 * Arabic counts (CLDR) by their last two digits: «قطعة واحدة | قطعتان | {count} قطع | {count}
 * قطعة» is 1, 2, 3–10 (and 103…) and the rest. A message with another number of forms keeps
 * vue-i18n's rule. Call it with the count: `t(key, count)` or `t(key, { count })`.
 */
const arabicPlural: PluralizationRule = (choice, choicesLength, orgRule) => {
  if (choicesLength !== ARABIC_FORMS.length + 1) {
    return orgRule ? orgRule(choice, choicesLength) : 0
  }
  const index = ARABIC_FORMS.indexOf(arabicCategories.select(Math.abs(choice)))
  return index >= 0 ? index : ARABIC_FORMS.length
}

export const i18n = createI18n({
  legacy: false,
  /**
   * Pages are pre-rendered in Arabic, so the app always starts in Arabic to hydrate that markup;
   * src/nuxt/plugins/i18n.ts then switches to the stored locale.
   */
  locale: DEFAULT_LOCALE,
  fallbackLocale: DEFAULT_LOCALE,
  messages: loadMessages() as Record<AppLocale, MessageSchema>,
  // English and Urdu: vue-i18n's own singular | plural.
  pluralRules: { ar: arabicPlural },
})

let storedLocaleApplied = false

/**
 * The language API requests go out in. In the browser, a request sent before the stored locale is
 * applied (the page is still hydrating its Arabic first render) already uses the stored one, so an
 * English or Urdu visitor does not get Arabic labels from it.
 */
export function requestLocale(): AppLocale {
  if (!storedLocaleApplied && typeof window !== 'undefined') {
    return readStoredLocale()
  }
  return i18n.global.locale.value as AppLocale
}

/** Switches to the stored locale once the pre-rendered page is hydrated (src/nuxt/plugins/i18n.ts). */
export function applyStoredLocale(): void {
  i18n.global.locale.value = readStoredLocale()
  storedLocaleApplied = true
}
