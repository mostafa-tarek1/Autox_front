import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { openProtectedFile } from '@/composables/useProtectedFile'

/** The tab `window.open` gives back, as far as the opener uses it. */
function fakeTab() {
  const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn<() => void>() }
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  return tab
}

const { createObjectURL, revokeObjectURL } = URL

afterEach(() => {
  vi.restoreAllMocks()
  Object.assign(URL, { createObjectURL, revokeObjectURL })
})

describe('openProtectedFile', () => {
  it("opens a file on another site as is, without asking our API or giving it this page", async () => {
    const tab = fakeTab()
    const { requests } = useFakeApi(() => ({ status: 500 }))

    await expect(
      openProtectedFile(async () => ({ external: 'https://accounting.example/invoices/1' })),
    ).resolves.toBe(true)

    expect(tab.location.href).toBe('https://accounting.example/invoices/1')
    expect(tab.opener).toBeNull()
    expect(requests).toHaveLength(0)
  })

  it('downloads one of our files with the token and shows the copy', async () => {
    const tab = fakeTab()
    Object.assign(URL, {
      createObjectURL: vi.fn<() => string>(() => 'blob:copy'),
      revokeObjectURL: vi.fn<() => void>(),
    })
    const { requests } = useFakeApi(() => ({ data: {} }))

    await openProtectedFile(
      async () => 'https://host/partsx-dashboard/web/v1/invoices/INV1/document',
    )

    expect(requests.map((request) => request.path)).toEqual(['invoices/INV1/document'])
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer test-token')
    expect(tab.location.href).toBe('blob:copy')
  })

  it('closes the tab when there is nothing to open', async () => {
    const tab = fakeTab()

    await expect(openProtectedFile(async () => null)).resolves.toBe(false)
    expect(tab.close).toHaveBeenCalled()
  })
})
