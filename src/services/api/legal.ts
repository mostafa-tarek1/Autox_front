import type { LegalSection } from '@/components/public/legal/types'
import { api } from '@/services/api/client'
import { parseRichHtml } from '@/services/api/richHtml'

/**
 * The public terms and privacy pages (`GET structures/{key}`, spec 019 §5): in the request's
 * language, an Urdu reader getting the Arabic when there is no Urdu version. `404` until the admin
 * publishes the page.
 */
export type LegalPageKey = 'terms_and_conditions' | 'privacy_policy'

export interface ApiLegalPage {
  main_title: string
  /** An introduction above the first section, HTML like the blocks'; usually empty. */
  desc1: string | null
  /** `description` is the dashboard editor's HTML (spec 023 §20). */
  blocks: Array<{ title: string; description: string | null }>
}

export function fetchLegalPage(key: LegalPageKey): Promise<ApiLegalPage> {
  return api<ApiLegalPage>(`structures/${key}`)
}

/** Each of the page's blocks is a numbered section of the design, listed in its contents. */
export function toLegalSections(page: ApiLegalPage): LegalSection[] {
  return page.blocks
    .filter((block) => block.title?.trim())
    .map((block, index) => ({
      id: `section-${index + 1}`,
      title: block.title.trim(),
      nodes: parseRichHtml(block.description),
    }))
}
