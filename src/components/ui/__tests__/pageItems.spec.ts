import { describe, expect, it } from 'vitest'

import { pageItems } from '@/components/ui/pageItems'

describe('pageItems', () => {
  it('shows the first pages, a gap and the last page on wide screens', () => {
    expect(pageItems(1, 20, 3, false)).toEqual([1, 2, 3, 4, 'gap', 20])
    expect(pageItems(9, 20, 3, false)).toEqual([1, 'gap', 8, 9, 10, 11, 'gap', 20])
  })

  it('puts no gap between pages that follow each other', () => {
    expect(pageItems(3, 20, 3, false)).toEqual([1, 2, 3, 4, 5, 'gap', 20])
  })

  it('keeps only the current page between the first and the last on phones', () => {
    expect(pageItems(9, 20, 3, true)).toEqual([1, 'gap', 9, 'gap', 20])
    expect(pageItems(1, 20, 3, true)).toEqual([1, 'gap', 20])
    expect(pageItems(20, 20, 3, true)).toEqual([1, 'gap', 19, 20])
  })

  it('lists every page when there are only a few', () => {
    expect(pageItems(2, 4, 3, true)).toEqual([1, 2, 3, 4])
    expect(pageItems(2, 5, 3, false)).toEqual([1, 2, 3, 4, 5])
  })
})
