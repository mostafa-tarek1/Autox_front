import { readonly, ref } from 'vue'

/** The supplier's PIN is 4 digits until the API says otherwise (`pin_length`). */
export const PIN_LENGTH = 4

const linksLocked = ref(false)

/**
 * Whether wrong PIN tries locked the supplier's WhatsApp links (spec 022 §5), which the profile's
 * PIN card shows: every link is locked after too many (`423 link_locked`), until the supplier
 * changes its PIN from the profile. `GET supplier/pin` says so (`links_locked`, spec 025 §3), and
 * a link's PIN screen that got the `423` in this tab says so before the card reads it.
 */
export function useSupplierPin() {
  return {
    linksLocked: readonly(linksLocked),
    /** A link answered `423 link_locked`. */
    markLocked(): void {
      linksLocked.value = true
    },
    /** What `GET supplier/pin` says (`links_locked`). */
    setLocked(locked: boolean): void {
      linksLocked.value = locked
    },
    /** The PIN was changed: that unlocks the links. */
    markUnlocked(): void {
      linksLocked.value = false
    },
  }
}
