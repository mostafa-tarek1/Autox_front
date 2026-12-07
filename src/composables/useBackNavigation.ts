import { useRouter, type RouteLocationRaw } from 'vue-router'

/**
 * "رجوع" for a page: back to the page the trader came from when it is a page of this app (the
 * router keeps it as `history.state.back`), otherwise to `fallback`, the page above this one (a
 * link opened from outside, or a fresh tab, has no page of the app behind it).
 */
export function useBackNavigation(): (fallback: RouteLocationRaw) => void {
  const router = useRouter()
  return (fallback) => {
    if (router.options.history.state.back) {
      router.back()
    } else {
      router.push(fallback)
    }
  }
}
