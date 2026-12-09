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

/** An object URL for a protected image, loaded in the browser and released with the component. */
export function useProtectedImage(url: MaybeRefOrGetter<string | null | undefined>) {
  const src = ref<string | null>(null)
  const failed = ref(false)
  let controller: AbortController | undefined

  function release(): void {
    controller?.abort()
    if (src.value) {
      URL.revokeObjectURL(src.value)
    }
    src.value = null
  }

  async function load(): Promise<void> {
    release()
    const next = toValue(url)
    failed.value = false
    if (!next) {
      return
    }
    const current = new AbortController()
    controller = current
    try {
      const blob = await apiBlob(next, current.signal)
      if (!current.signal.aborted) {
        src.value = URL.createObjectURL(blob)
      }
    } catch {
      failed.value = !current.signal.aborted
    }
  }

  onMounted(load)
  watch(() => toValue(url), load)
  onBeforeUnmount(release)

  return { src, failed }
}
