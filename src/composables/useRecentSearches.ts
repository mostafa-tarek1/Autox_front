import { onMounted, ref } from 'vue'

export const RECENT_SEARCHES_KEY = 'autox.recentSearches'
const LIMIT = 5

/**
 * The trader's last searches, newest first, kept in this browser (the API has no list of them).
 * Read once mounted, so the pre-rendered page and the first client render show none.
 */
export function useRecentSearches() {
  const recent = ref<string[]>([])

  onMounted(() => {
    recent.value = read()
  })

  function remember(term: string): void {
    recent.value = [term, ...recent.value.filter((item) => item !== term)].slice(0, LIMIT)
    write(recent.value)
  }

  function forget(index: number): void {
    recent.value = recent.value.filter((_, position) => position !== index)
    write(recent.value)
  }

  return { recent, remember, forget }
}

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

function write(terms: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(terms))
  } catch {
    // Storage unavailable: the list lasts until the page closes.
  }
}
