<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import CallingIcon from '@/assets/icons/calling--stroke-rounded.svg'
import SupportIcon from '@/assets/icons/customer-service-02--solid-standard.svg'
import WhatsappIcon from '@/assets/icons/whatsapp--stroke-rounded.svg'
import { usePublicContacts } from '@/composables/usePublicContacts'

const { t } = useI18n()
const isOpen = ref(false)

/**
 * The admin's phone and WhatsApp numbers (`GET structures/contact`, the footer's standing in for
 * an empty one), read once mounted with the footer's: the server render has none, and an action
 * waits for its value.
 */
const { phone, phoneHref, whatsapp, whatsappHref } = usePublicContacts()
const actions = computed(() => [
  ...(phone.value ? [{ key: 'call', href: phoneHref.value, icon: CallingIcon }] : []),
  ...(whatsapp.value ? [{ key: 'whatsapp', href: whatsappHref.value, icon: WhatsappIcon }] : []),
])

/** The design expands the button on hover; touch screens keep the tap toggle. */
function openOnHover(event: PointerEvent): void {
  if (event.pointerType === 'mouse') {
    isOpen.value = true
  }
}

/** A mouse click keeps the hover-opened menu open; taps and the keyboard toggle it. */
function toggle(event: MouseEvent): void {
  isOpen.value = (event as PointerEvent).pointerType === 'mouse' ? true : !isOpen.value
}

function closeOnHover(event: PointerEvent): void {
  if (event.pointerType === 'mouse') {
    isOpen.value = false
  }
}
</script>

<template>
  <div
    class="fixed start-4 bottom-6 z-30 flex flex-col items-center gap-2 xl:start-8"
    @pointerenter="openOnHover"
    @pointerleave="closeOnHover"
  >
    <Transition
      enter-active-class="transition duration-200"
      enter-from-class="opacity-0 translate-y-2"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0 translate-y-2"
    >
      <ul v-if="isOpen" id="support-actions" class="flex flex-col gap-2">
        <li v-for="action in actions" :key="action.key">
          <a
            :href="action.href"
            :aria-label="t(`support.${action.key}`)"
            target="_blank"
            rel="noopener noreferrer"
            class="grid size-10 place-items-center rounded-2xl bg-accent p-2 text-primary shadow-soft"
          >
            <component :is="action.icon" class="size-6" aria-hidden="true" />
          </a>
        </li>
      </ul>
    </Transition>
    <button
      type="button"
      class="grid size-12 place-items-center rounded-2xl p-3 shadow-soft transition-colors"
      :class="isOpen ? 'bg-primary text-accent' : 'bg-accent text-primary'"
      :aria-label="t('support.open')"
      :aria-expanded="isOpen"
      aria-controls="support-actions"
      @click="toggle"
    >
      <SupportIcon class="size-6" aria-hidden="true" />
    </button>
  </div>
</template>
