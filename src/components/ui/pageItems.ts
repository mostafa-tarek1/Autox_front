/** A page number, or the «•••» between two runs of pages. */
export type PageItem = number | 'gap'

/**
 * The buttons of the pagination bar: the first page, a window of pages around the current one,
 * then the last page, with «•••» wherever pages are skipped.
 * - Wide screens (`compact` false): the window starts one page before the current one and shows
 *   `siblings + 1` pages, «1 2 3 4 ••• 20» on the first page (as in the design).
 * - Phones (`compact`): the window is the current page alone, «1 ••• 9 ••• 20», so the bar and
 *   its arrows stay on one line at 360px.
 */
export function pageItems(
  page: number,
  total: number,
  siblings: number,
  compact: boolean,
): PageItem[] {
  const shown = compact ? 1 : siblings + 1
  if (total <= shown + (compact ? 3 : 1)) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }
  const first = compact ? page : page - 1
  const start = Math.max(1, Math.min(first, total - (compact ? 1 : siblings)))
  const window = Array.from({ length: shown }, (_, index) => start + index).filter(
    (number) => number < total,
  )

  const result: PageItem[] = []
  if (start > 1) {
    result.push(1)
    if (start > 2) {
      result.push('gap')
    }
  }
  result.push(...window)
  if ((window.at(-1) ?? 0) < total - 1) {
    result.push('gap')
  }
  result.push(total)
  return result
}
