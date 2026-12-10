<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core'
import { nextTick, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'
import CancelIcon from '@/assets/icons/cancel-circle--stroke-rounded.svg'

/**
 * «القطع البديلة» at the foot of a search result card: the collapsed row of the home frame
 * ("Section 1") opens the frame «القطع البديله», a white panel with ✕ at its top start corner over
 * the alternative cards (the default slot). The panel has a drop shadow, so it floats over the
 * results below the row, as wide as the row, rather than pushing them down.
 * The row toggles it; ✕, Escape, a click outside it or tabbing past it closes it. Opening moves
 * focus into the panel; ✕ and Escape bring it back to the row.
 */
defineProps<{
  /** Accessible name of the panel, e.g. «القطع البديلة لـ 04465-0K240». */
  label: string
}>()
const { t } = useI18n()

const isOpen = ref(false)
const panelId = useId()
const root = useTemplateRef<HTMLElement>('root')
const toggleButton = useTemplateRef<HTMLButtonElement>('toggleButton')
const panel = useTemplateRef<HTMLElement>('panel')

async function open(): Promise<void> {
  isOpen.value = true
  await nextTick()
  panel.value?.focus()
}

function close(returnFocus: boolean): void {
  if (!isOpen.value) {
    return
  }
  isOpen.value = false
  if (returnFocus) {
    toggleButton.value?.focus()
  }
}

function toggle(): void {
  if (isOpen.value) {
    close(true)
  } else {
    void open()
  }
}

/** Focus going to the next card would land under the panel, so it closes (focus stays there). */
function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget
  if (next instanceof Node && !root.value?.contains(next)) {
    close(false)
  }
}

onClickOutside(root, () => close(false))
onKeyStroke('Escape', () => close(true))
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button
      ref="toggleButton"
      type="button"
      class="flex w-full items-center gap-2 rounded-xl border-[0.5px] border-accent/50 bg-surface p-3 text-start text-button text-primary"
      :aria-expanded="isOpen"
      :aria-controls="panelId"
      @click="toggle"
    >
      <span class="flex-1">{{ t('catalog.alternatives.title') }}</span>
      <span class="sr-only">
        {{ isOpen ? t('catalog.alternatives.hide') : t('catalog.alternatives.show') }}
      </span>
      <ArrowDownIcon
        class="size-5 shrink-0 text-secondary transition-transform"
        :class="isOpen && 'rotate-180'"
        aria-hidden="true"
      />
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="isOpen"
        :id="panelId"
        ref="panel"
        role="dialog"
        :aria-label="label"
        tabindex="-1"
        class="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-4 rounded-xl border border-line bg-white p-4 shadow-soft outline-none"
      >
        <button
          type="button"
          class="self-start rounded-full text-secondary transition-colors hover:text-ink"
          :aria-label="t('common.close')"
          @click="close(true)"
        >
          <CancelIcon class="size-6" aria-hidden="true" />
        </button>
        <slot />
      </div>
    </Transition>
  </div>
</template>
