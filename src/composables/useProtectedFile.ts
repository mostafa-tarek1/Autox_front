import { onBeforeUnmount, onMounted, ref, watch, type MaybeRefOrGetter, toValue } from 'vue'

import { apiBlob } from '@/services/api/client'

/** A file somewhere else (the accounting system's invoice page): opened as is, without our token. */
export interface ExternalFile {
  external: string
}

/**
 * Opens a file the API serves to its owner only (an invoice PDF): a tab is opened at the click, so
 * the browser does not block it as a pop-up, then pointed at the downloaded copy. `resolveUrl` may
 * look the file up first; `null` means there is none (the tab closes, `false` is returned). An
 * `ExternalFile` is opened in that tab directly. `fetchBlob` reads the file with the trader's token
 * unless another is given (the supplier's: `supplierApiBlob`).
 */
export async function openProtectedFile(
  resolveUrl: () => Promise<string | ExternalFile | null>,
  fetchBlob: (url: string) => Promise<Blob> = (url) => apiBlob(url),
): Promise<boolean> {
  const tab = window.open('', '_blank')
  try {
    const url = await resolveUrl()
    if (!url) {
      tab?.close()
      return false
    }
    if (typeof url !== 'string') {
      if (tab) {
        // The other site gets no handle on this page.
        tab.opener = null
        tab.location.href = url.external
      } else {
        window.location.assign(url.external)
      }
      return true
    }
    const objectUrl = URL.createObjectURL(await fetchBlob(url))
    if (tab) {
      tab.location.href = objectUrl
    } else {
      window.location.assign(objectUrl)
    }
    // The tab keeps its own copy once loaded.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    return true
  } catch (error) {
    tab?.close()
    throw error
  }
}

/**
 * Protected images download a few at a time, app-wide: a page of return photos holds dozens, and
 * the API allows 60 requests a minute.
 */
const MAX_DOWNLOADS = 3
/** How long an image outlives its last user: a list read again (another language) reuses it. */
const KEEP_MS = 60_000
/** How far off screen a lazy image starts downloading. */
const NEAR_MARGIN = '300px'

let downloading = 0
const waiting: Array<() => void> = []

/** Runs `task` once fewer than `MAX_DOWNLOADS` run; an abort while it waits drops it. */
async function inTurn<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
  signal.throwIfAborted()
  if (downloading < MAX_DOWNLOADS) {
    downloading++
  } else {
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        signal.removeEventListener('abort', cancel)
        resolve()
      }
      const cancel = () => {
        waiting.splice(waiting.indexOf(start), 1)
        reject(signal.reason)
      }
      waiting.push(start)
      signal.addEventListener('abort', cancel, { once: true })
    })
  }
  try {
    return await task()
  } finally {
    // The slot passes straight to the next in line.
    const next = waiting.shift()
    if (next) {
      next()
    } else {
      downloading--
    }
  }
}

interface CachedImage {
  users: number
  objectUrl: string | null
  ready: Promise<string>
  controller: AbortController
  expiry?: ReturnType<typeof setTimeout>
}

/** One download per URL, shared by every component showing it. */
const images = new Map<string, CachedImage>()

function forget(url: string, image: CachedImage): void {
  clearTimeout(image.expiry)
  if (images.get(url) === image) {
    images.delete(url)
  }
  if (image.objectUrl) {
    URL.revokeObjectURL(image.objectUrl)
  }
}

function download(url: string): CachedImage {
  const controller = new AbortController()
  const image: CachedImage = {
    users: 0,
    objectUrl: null,
    controller,
    ready: inTurn(controller.signal, () => apiBlob(url, controller.signal)).then((blob) => {
      controller.signal.throwIfAborted()
      image.objectUrl = URL.createObjectURL(blob)
      return image.objectUrl
    }),
  }
  // A failed download is not kept: the next component to show it tries again.
  image.ready.catch(() => forget(url, image))
  return image
}

/**
 * The object URL of a protected image, and a `release` to call once it is no longer shown. Its
 * last user's release cancels a download not done yet, or revokes the URL `KEEP_MS` later.
 */
function borrowImage(url: string): { ready: Promise<string>; release: () => void } {
  let image = images.get(url)
  if (!image) {
    image = download(url)
    images.set(url, image)
  }
  const held = image
  held.users++
  clearTimeout(held.expiry)
  let released = false
  return {
    ready: held.ready,
    release() {
      if (released) {
        return
      }
      released = true
      held.users--
      if (held.users > 0) {
        return
      }
      if (held.objectUrl) {
        held.expiry = setTimeout(() => forget(url, held), KEEP_MS)
      } else {
        held.controller.abort()
        forget(url, held)
      }
    },
  }
}

/**
 * An object URL for a protected image, loaded in the browser and released with the component.
 * The download waits its turn (`MAX_DOWNLOADS`), and is shared with every other component showing
 * the same URL. With `lazy` (the element standing in for the image), it starts only once that
 * element comes near the screen. `failed`: the download failed.
 */
export function useProtectedImage(
  url: MaybeRefOrGetter<string | null | undefined>,
  options: { lazy?: MaybeRefOrGetter<Element | null | undefined> } = {},
) {
  const src = ref<string | null>(null)
  const failed = ref(false)
  /** Whether the image may download: at once without `lazy`. */
  const isNear = ref(!options.lazy)
  let isMounted = false
  let borrowed: { url: string; release: () => void } | null = null
  let observer: IntersectionObserver | undefined

  function release(): void {
    borrowed?.release()
    borrowed = null
    src.value = null
  }

  async function load(): Promise<void> {
    const next = (isMounted && isNear.value && toValue(url)) || null
    if (next === (borrowed?.url ?? null)) {
      return
    }
    release()
    failed.value = false
    if (!next) {
      return
    }
    const loan = borrowImage(next)
    const current = { url: next, release: loan.release }
    borrowed = current
    try {
      const objectUrl = await loan.ready
      if (borrowed === current) {
        src.value = objectUrl
      }
    } catch {
      if (borrowed === current) {
        failed.value = true
      }
    }
  }

  function observe(element: Element | null | undefined): void {
    if (element && observer && !isNear.value) {
      observer.observe(element)
    }
  }

  /** Browser only: waits for the `lazy` element to come near the screen. */
  function watchNearness(): void {
    if (isNear.value) {
      return
    }
    if (typeof IntersectionObserver === 'undefined') {
      isNear.value = true
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          isNear.value = true
          observer?.disconnect()
        }
      },
      { rootMargin: NEAR_MARGIN },
    )
    observe(toValue(options.lazy))
  }

  onMounted(() => {
    isMounted = true
    watchNearness()
    void load()
  })
  watch(
    () => toValue(options.lazy),
    (element, previous) => {
      if (previous) {
        observer?.unobserve(previous)
      }
      observe(element)
    },
  )
  watch([() => toValue(url), isNear], () => void load())
  onBeforeUnmount(() => {
    observer?.disconnect()
    release()
  })

  return { src, failed }
}
