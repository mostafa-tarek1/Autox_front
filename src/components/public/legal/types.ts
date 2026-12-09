import type { RichNode } from '@/services/api/richHtml'

/** Legal copy. Text may mark bold runs with `**…**` (rendered as <strong>, never as HTML). */
export type LegalBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'list'; ordered?: boolean; items: Array<string | { text: string; items: string[] }> }

/** A numbered section: the design's blocks (the dashboard's copy) or the admin's HTML. */
export type LegalSection = { id: string; title: string } & (
  | { blocks: LegalBlock[] }
  | { nodes: RichNode[] }
)
