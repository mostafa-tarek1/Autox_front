/**
 * The admin's rich text (spec 023 §20–§21): the dashboard editor saves sanitized HTML, which is
 * read here into a tree of the allowed tags and drawn by `RichNodes`, never put in as markup.
 */

/** The tags the editor may use, as they are drawn (a heading inside a section is an `h3`). */
export type RichTag = 'p' | 'br' | 'h3' | 'ul' | 'ol' | 'li' | 'strong' | 'em' | 'u' | 'a'

export type RichNode =
  | { type: 'text'; text: string }
  | {
      type: 'element'
      tag: RichTag
      children: RichNode[]
      /** Links only: an http(s), mailto or tel address, or a path on this site. */
      href?: string
      title?: string
      /** Another site: opened in a new tab. */
      external?: boolean
    }

/** The editor's tags, as drawn here; any other element is replaced by its content. */
const TAGS: Record<string, RichTag> = {
  P: 'p',
  BR: 'br',
  H1: 'h3',
  H2: 'h3',
  H3: 'h3',
  H4: 'h3',
  UL: 'ul',
  OL: 'ol',
  LI: 'li',
  STRONG: 'strong',
  B: 'strong',
  EM: 'em',
  I: 'em',
  U: 'u',
  A: 'a',
}

/** Elements dropped with their content. */
const DROPPED = new Set([
  'SCRIPT',
  'STYLE',
  'TEMPLATE',
  'NOSCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
  'MATH',
  'HEAD',
  'TITLE',
  'FORM',
  'INPUT',
  'BUTTON',
  'SELECT',
  'TEXTAREA',
  'IMG',
  'VIDEO',
  'AUDIO',
])

const TEXT_NODE = 3
const ELEMENT_NODE = 1

function safeHref(raw: string | null): { href: string; external: boolean } | null {
  const value = raw?.trim()
  if (!value) {
    return null
  }
  if (value.startsWith('#') || (value.startsWith('/') && !value.startsWith('//'))) {
    return { href: value, external: false }
  }
  try {
    const url = new URL(value)
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return { href: url.href, external: true }
    }
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') {
      return { href: url.href, external: false }
    }
  } catch {
    // Not an address: the text stays, without the link.
  }
  return null
}

function toNodes(parent: Node): RichNode[] {
  return Array.from(parent.childNodes).flatMap((child): RichNode[] => {
    if (child.nodeType === TEXT_NODE) {
      return child.textContent ? [{ type: 'text', text: child.textContent }] : []
    }
    if (child.nodeType !== ELEMENT_NODE) {
      return []
    }
    const element = child as Element
    const name = element.tagName.toUpperCase()
    if (DROPPED.has(name)) {
      return []
    }
    const children = toNodes(element)
    const tag = TAGS[name]
    if (!tag) {
      return children
    }
    if (tag !== 'a') {
      return [{ type: 'element', tag, children }]
    }
    const link = safeHref(element.getAttribute('href'))
    if (!link) {
      return children
    }
    const title = element.getAttribute('title')?.trim()
    return [{ type: 'element', tag, children, ...link, ...(title ? { title } : {}) }]
  })
}

/**
 * The admin's HTML (the dashboard editor's: `p`, `br`, `strong`, `em`, `u`, `h2`/`h3`, lists and
 * links) as a tree of the allowed tags: attributes are dropped but a safe link's address and title,
 * scripts and the like go with their content, other elements leave their content. Browser only
 * (pages read the API once mounted); `[]` without a DOM.
 */
export function parseRichHtml(html: string | null | undefined): RichNode[] {
  if (!html?.trim() || typeof DOMParser === 'undefined') {
    return []
  }
  return toNodes(new DOMParser().parseFromString(html, 'text/html').body)
}

/** Whether the nodes show anything: the editor saves an emptied field as `<p><br></p>`. */
export function hasRichText(nodes: RichNode[]): boolean {
  return nodes.some((node) =>
    node.type === 'text' ? node.text.trim() !== '' : hasRichText(node.children),
  )
}
