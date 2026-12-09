import type { AppLocale } from '@/plugins/i18n'
import { supplierApi } from '@/services/api/supplier/client'

/**
 * The supplier terms (spec 004 §شروط الاستخدام, 019 §5): one published version at a time, which
 * the supplier accepts once; the Arabic text is the binding one (C-98). The texts are plain text
 * (the admin writes them in a textarea), never HTML.
 */
export interface SupplierTerms {
  version: number
  published_at: string
  /** In the request's language: Urdu falls back to Arabic. */
  body: string
  body_ar: string
  body_en: string
  /** `null` when the version has no Urdu text (019 §5). */
  body_ur?: string | null
  /** Whether the supplier accepted this version. */
  accepted: boolean
}

/** `404` until a version is published. Allowed before the terms are accepted. */
export function fetchSupplierTerms(): Promise<SupplierTerms> {
  return supplierApi<SupplierTerms>('terms')
}

/**
 * `POST terms/accept` with the version shown. `409` `{terms_version}`: a newer version was
 * published since; read it again and show it.
 */
export async function acceptSupplierTerms(version: number): Promise<void> {
  await supplierApi<unknown>('terms/accept', { method: 'POST', body: { version } })
}

/** The text in `locale` without asking the server again: Urdu, when missing, is the Arabic. */
export function termsBody(terms: SupplierTerms, locale: string): string {
  const texts: Record<AppLocale, string | null | undefined> = {
    ar: terms.body_ar,
    en: terms.body_en,
    ur: terms.body_ur ?? terms.body_ar,
  }
  return texts[locale as AppLocale] || terms.body
}
