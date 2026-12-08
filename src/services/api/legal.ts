import type { LegalBlock, LegalSection } from '@/components/public/legal/types'
import { api } from '@/services/api/client'

/**
 * The public terms and privacy pages (`GET structures/{key}`, spec 019 §5): in the request's
 * language, an Urdu reader getting the Arabic when there is no Urdu version. `404` until the admin
 * publishes the page.
 */
export type LegalPageKey = 'terms_and_conditions' | 'privacy_policy'

export interface ApiLegalPage {
  main_title: string
  /** An introduction above the first section; usually empty. */
  desc1: string | null
  blocks: Array<{ title: string; description: string | null }>
}

export function fetchLegalPage(key: LegalPageKey): Promise<ApiLegalPage> {
  return api<ApiLegalPage>(`structures/${key}`)
}

const BULLET = /^([ \t]*)[-•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/
const SUBHEADING = /^\s*#{1,3}\s+(.*)$/

/**
 * The admin's plain text as the design's blocks: a line is a paragraph, `### …` a subheading,
 * `- …` (or `• …`) a bullet and `1. …` a numbered item; a bullet indented under another is its
 * child. `**…**` stays for the bold runs.
 */
export function parseLegalText(text: string | null | undefined): LegalBlock[] {
  const blocks: LegalBlock[] = []
  let list: Extract<LegalBlock, { type: 'list' }> | null = null

  for (const raw of (text ?? '').split(/\r?\n/)) {
    if (!raw.trim()) {
      list = null
      continue
    }
    const bullet = raw.match(BULLET)
    const numbered = bullet ? null : raw.match(NUMBERED)
    if (bullet && bullet[1] && list?.items.length) {
      const last = list.items[list.items.length - 1] as string | { text: string; items: string[] }
      const parent = typeof last === 'string' ? { text: last, items: [] } : last
      parent.items.push((bullet[2] ?? '').trim())
      list.items[list.items.length - 1] = parent
      continue
    }
    if (bullet || numbered) {
      const ordered = Boolean(numbered)
      if (!list || Boolean(list.ordered) !== ordered) {
        list = ordered ? { type: 'list', ordered, items: [] } : { type: 'list', items: [] }
        blocks.push(list)
      }
      list.items.push(((bullet ? bullet[2] : numbered?.[1]) ?? '').trim())
      continue
    }
    list = null
    const heading = raw.match(SUBHEADING)
    blocks.push(
      heading
        ? { type: 'subheading', text: (heading[1] ?? '').trim() }
        : { type: 'paragraph', text: raw.trim() },
    )
  }
  return blocks
}

/** Each of the page's blocks is a numbered section of the design, listed in its contents. */
export function toLegalSections(page: ApiLegalPage): LegalSection[] {
  return page.blocks
    .filter((block) => block.title?.trim())
    .map((block, index) => ({
      id: `section-${index + 1}`,
      title: block.title.trim(),
      blocks: parseLegalText(block.description),
    }))
}
