import { describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { ApiError } from '@/services/api/client'
import {
  confirmImport,
  discardImport,
  fetchImportRows,
  importedCount,
  isImportBusy,
  removeImportRow,
  type CatalogImport,
} from '@/services/api/supplier/products'

const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }

function job(status: CatalogImport['status'], summary: CatalogImport['summary'] = null) {
  return {
    id: 7,
    kind: 'supplier_offers',
    original_name: 'stock.xls',
    status,
    status_label: status,
    summary,
    confirmed_at: null,
    expires_at: null,
    started_at: null,
    finished_at: null,
    created_at: null,
  } satisfies CatalogImport
}

describe('the review of an offers file (025 §12)', () => {
  it('lists the rows a page at a time, all of them or one kind', async () => {
    const { requests } = useFakeApi(
      () => ({ data: { rows: [], meta: { current_page: 1, last_page: 1, total: 0 } } }),
      SUPPLIER,
    )

    await fetchImportRows(7)
    await fetchImportRows(7, { page: 2, filter: 'invalid' })

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['GET', 'supplier/offers/imports/7/rows?page=1'],
      ['GET', 'supplier/offers/imports/7/rows?filter=invalid&page=2'],
    ])
    expect(requests[0]!.headers.get('Authorization')).toBe('Bearer supplier-token')
  })

  it('removes a row by its line, confirms and discards the file', async () => {
    const { requests } = useFakeApi(
      (request) => ({
        status: request.method === 'POST' ? 202 : 200,
        data: job(request.method === 'POST' ? 'queued' : 'review'),
      }),
      SUPPLIER,
    )

    expect((await removeImportRow(7, 14)).data.status).toBe('review')
    expect((await confirmImport(7)).status).toBe(202)
    await discardImport(7)

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'DELETE supplier/offers/imports/7/rows/14',
      'POST supplier/offers/imports/7/confirm',
      'DELETE supplier/offers/imports/7',
    ])
  })

  it("carries the refusal's code", async () => {
    useFakeApi(
      () => ({
        status: 409,
        message: 'هذا الملف لم يعد بانتظار مراجعتك.',
        data: { code: 'not_in_review' },
      }),
      SUPPLIER,
    )

    const refused = await confirmImport(7).catch((caught: unknown) => caught)

    expect(refused).toBeInstanceOf(ApiError)
    expect(refused).toMatchObject({ status: 409, code: 'not_in_review' })
  })

  it('asks again while the file is read or applied, never while it waits or is over', () => {
    const statuses = ['queued', 'processing', 'review', 'completed', 'failed', 'discarded'] as const

    expect(statuses.filter((status) => isImportBusy(job(status)))).toEqual(['queued', 'processing'])
  })

  it('counts the offers added or changed, not the rows of the file', () => {
    expect(
      importedCount(
        job('completed', { rows: 3, created: 2, updated: 0, new_parts: 0, rejected: 1 }),
      ),
    ).toBe(2)
    expect(importedCount(job('completed', { rows: 4, created: 1, updated: 2, rejected: 1 }))).toBe(
      3,
    )
    expect(importedCount(job('failed', { failure: 'الملف غير مقروء.' }))).toBe(0)
  })
})
