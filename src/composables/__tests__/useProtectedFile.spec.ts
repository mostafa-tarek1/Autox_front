import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, useTemplateRef } from 'vue'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { openProtectedFile, useProtectedImage } from '@/composables/useProtectedFile'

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

/** An IntersectionObserver whose targets come on screen when the test says so. */
class FakeObserver {
  static all: FakeObserver[] = []
  readonly targets = new Set<Element>()

  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeObserver.all.push(this)
  }

  observe(target: Element): void {
    this.targets.add(target)
  }

  unobserve(target: Element): void {
    this.targets.delete(target)
  }

  disconnect(): void {
    this.targets.clear()
  }

  /** Brings every observed element near the screen. */
  static showAll(): void {
    for (const observer of FakeObserver.all) {
      const entries = [...observer.targets].map(
        (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry,
      )
      if (entries.length) {
        observer.callback(entries, observer as unknown as IntersectionObserver)
      }
    }
  }
}

/** Shows a protected image; `lazy`, once its stand-in comes near the screen. */
const Photo = defineComponent({
  props: { url: { type: String, required: true }, lazy: Boolean },
  setup(props) {
    const standIn = useTemplateRef<HTMLElement>('standIn')
    const { src, failed } = useProtectedImage(() => props.url, props.lazy ? { lazy: standIn } : {})
    return () =>
      src.value
        ? h('img', { src: src.value })
        : h('span', { ref: 'standIn', class: failed.value ? 'failed' : 'loading' })
  },
})

describe('useProtectedImage', () => {
  /** Photo requests the fake API holds until `answerAll` (a real one answers in its own time). */
  let held: Array<(reply: FakeReply) => void>
  let mounted: VueWrapper[]
  let created: number

  beforeEach(() => {
    held = []
    mounted = []
    created = 0
    FakeObserver.all = []
    // A released image is revoked a minute later: those timers never outlive a test.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    Object.assign(URL, {
      createObjectURL: vi.fn<() => string>(() => `blob:image-${++created}`),
      revokeObjectURL: vi.fn<(url: string) => void>(),
    })
  })

  afterEach(async () => {
    mounted.forEach((wrapper) => wrapper.unmount())
    await answerAll()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function server(reply: (path: string) => FakeReply | null = () => null) {
    return useFakeApi((request) => {
      const now = reply(request.path)
      return now ?? new Promise<FakeReply>((resolve) => held.push(resolve))
    })
  }

  async function answerAll(reply: FakeReply = { data: {} }): Promise<void> {
    while (held.length) {
      held.splice(0).forEach((resolve) => resolve(reply))
      await flushPromises()
    }
  }

  async function show(url: string, lazy = false): Promise<VueWrapper> {
    const wrapper = mount(Photo, { props: { url, lazy } })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('downloads three images at a time, the next as soon as one is done', async () => {
    const { requests } = server()

    for (let index = 1; index <= 5; index++) {
      await show(`returns/QUEUE00001/photos/${index}`)
    }
    expect(requests.map((request) => request.path)).toEqual([
      'returns/QUEUE00001/photos/1',
      'returns/QUEUE00001/photos/2',
      'returns/QUEUE00001/photos/3',
    ])

    held.shift()!({ data: {} })
    await flushPromises()
    expect(requests).toHaveLength(4)
    expect(mounted[0]!.find('img').attributes('src')).toBe('blob:image-1')
  })

  it('never sends a download its image left before its turn', async () => {
    const { requests } = server()

    for (let index = 1; index <= 4; index++) {
      await show(`returns/LEAVE00001/photos/${index}`)
    }
    mounted[3]!.unmount()
    await answerAll()

    expect(requests.map((request) => request.path)).not.toContain('returns/LEAVE00001/photos/4')
  })

  it('downloads an image shown twice once, and revokes it a minute after the last one leaves', async () => {
    const { requests } = server(() => ({ data: {} }))
    const url = 'returns/SHARE00001/photos/1'

    const first = await show(url)
    const second = await show(url)
    expect(requests).toHaveLength(1)
    expect(second.find('img').attributes('src')).toBe(first.find('img').attributes('src'))

    first.unmount()
    second.unmount()
    // The list read again (another language) shows it at once, from the same copy.
    const again = await show(url)
    expect(requests).toHaveLength(1)
    expect(again.find('img').attributes('src')).toBe('blob:image-1')

    again.unmount()
    vi.advanceTimersByTime(59_000)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1_000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image-1')
  })

  it('waits until its place comes near the screen', async () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const { requests } = server(() => ({ data: {} }))

    const wrapper = await show('returns/LAZY000001/photos/1', true)
    expect(requests).toHaveLength(0)
    expect(wrapper.find('.loading').exists()).toBe(true)

    FakeObserver.showAll()
    await flushPromises()
    expect(requests.map((request) => request.path)).toEqual(['returns/LAZY000001/photos/1'])
    expect(wrapper.find('img').exists()).toBe(true)
  })

  it('says when the download failed, and a later one tries again', async () => {
    const { requests } = server(() => ({ status: 500, message: 'خطأ' }))
    const url = 'returns/FAIL000001/photos/1'

    expect((await show(url)).find('.failed').exists()).toBe(true)
    expect((await show(url)).find('.failed').exists()).toBe(true)
    expect(requests).toHaveLength(2)
  })
})
