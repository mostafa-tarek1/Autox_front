import { readonly, ref } from 'vue'

/** The supplier's PIN is 4 digits until the API says otherwise (`pin_length`). */
export const PIN_LENGTH = 4

const linksLocked = ref(false)

/**
 * What the PIN screen of a WhatsApp link learnt and the profile's PIN card shows (spec 022 §5):
 * every link of the supplier is locked after too many wrong tries (`423 link_locked`), until it
 * changes its PIN from the profile. The profile itself has no call that says so, so the card knows
 * only what a link answered in this tab.
 */
export function useSupplierPin() {
  return {
    linksLocked: readonly(linksLocked),
    /** A link answered `423 link_locked`. */
    markLocked(): void {
      linksLocked.value = true
    },
    /** The PIN was changed: that unlocks the links. */
    markUnlocked(): void {
      linksLocked.value = false
    },
  }
}
