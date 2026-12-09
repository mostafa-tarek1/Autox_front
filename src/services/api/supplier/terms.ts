import type { LegalSection } from '@/components/public/legal/types'
import type { AppLocale } from '@/plugins/i18n'
import { parseRichHtml } from '@/services/api/richHtml'
import { supplierApi } from '@/services/api/supplier/client'

/**
 * The supplier terms (spec 004 §شروط الاستخدام, 019 §5, 025 §4): one published version at a time,
 * which the supplier accepts once; the Arabic text is the binding one (C-98). The admin writes each
 * version as titled blocks of sanitised HTML, like the public terms page's
 * (`GET structures/terms_and_conditions`); a version published before blocks existed is one block,
 * «شروط الاستخدام», with its text.
 */
export interface SupplierTermsBlock {
  title: string
  /** Sanitised HTML (`<p>`, `<strong>`, lists as `<ul><li>`…), drawn through `parseRichHtml`. */
  description: string | null
}

export interface SupplierTerms {
  version: number
  published_at: string
  /** In the request's language: Urdu when the version has it, the Arabic otherwise. */
  blocks: SupplierTermsBlock[]
  blocks_ar: SupplierTermsBlock[]
  blocks_en: SupplierTermsBlock[]
  /** `null` when the version has no Urdu text (019 §5). */
  blocks_ur: SupplierTermsBlock[] | null
  /** Whether the supplier accepted this version. */
  accepted: boolean
  /** The last version the supplier accepted, `null` when it never accepted one. */
  accepted_version: number | null
  /** When it accepted `accepted_version`. */
  accepted_at: string | null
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

/** The blocks in `locale` without asking the server again: Urdu, when missing, is the Arabic. */
export function termsBlocks(terms: SupplierTerms, locale: string): SupplierTermsBlock[] {
  const blocks: Record<AppLocale, SupplierTermsBlock[] | null | undefined> = {
    ar: terms.blocks_ar,
    en: terms.blocks_en,
    ur: terms.blocks_ur ?? terms.blocks_ar,
  }
  const inLocale = blocks[locale as AppLocale]
  return inLocale?.length ? inLocale : terms.blocks
}

/**
 * The blocks as the numbered sections of the design (Figma 1314:13662), listed in its contents as
 * on the public terms page. Browser only, like `parseRichHtml`.
 */
export function termsSections(blocks: SupplierTermsBlock[]): LegalSection[] {
  return blocks
    .filter((block) => block.title?.trim())
    .map((block, index) => ({
      id: `terms-section-${index + 1}`,
      title: block.title.trim(),
      nodes: parseRichHtml(block.description),
    }))
}

/** Whether the supplier accepted an earlier version than the one published: a new one came out. */
export function isNewerThanAccepted(terms: SupplierTerms): boolean {
  return (
    !terms.accepted && terms.accepted_version !== null && terms.accepted_version < terms.version
  )
}
