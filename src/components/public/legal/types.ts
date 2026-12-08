/** Legal copy. Text may mark bold runs with `**…**` (rendered as <strong>, never as HTML). */
export type LegalBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'list'; ordered?: boolean; items: Array<string | { text: string; items: string[] }> }

export interface LegalSection {
  id: string
  title: string
  blocks: LegalBlock[]
}
