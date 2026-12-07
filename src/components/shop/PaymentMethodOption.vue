<script setup lang="ts">
import { useId } from 'vue'

/**
 * One selectable payment method row (Figma "button" set 386:9427): radio semantics, lime border
 * when checked. Card brands show their logo on a white tile; wallet and bank show a 28px icon.
 * A method the server says cannot be used here is disabled, with its reason as the hint; an
 * available one may show its fee there.
 */
defineProps<{
  value: string
  label: string
  logo?: string
  name: string
  disabled?: boolean
  hint?: string
}>()
const selected = defineModel<string | null>({ default: null })
const hintId = useId()
</script>

<template>
  <label
    class="flex min-h-[62px] items-center gap-2 rounded-xl border bg-surface px-6 py-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
    :class="[
      disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
      selected === value
        ? 'border-accent'
        : disabled
          ? 'border-line'
          : 'border-line hover:border-accent',
    ]"
  >
    <input
      v-model="selected"
      type="radio"
      :name="name"
      :value="value"
      :disabled="disabled"
      :aria-describedby="hint ? hintId : undefined"
      class="sr-only"
    />
    <span
      v-if="logo"
      class="grid h-[29px] w-11 shrink-0 place-items-center rounded-lg bg-white p-1"
    >
      <img :src="logo" alt="" width="37" height="19" class="max-h-[19px] w-[37px] object-contain" />
    </span>
    <span v-else class="grid size-7 shrink-0 place-items-center text-primary">
      <slot name="icon" />
    </span>
    <span class="flex min-w-0 flex-col items-start gap-0.5">
      <span class="text-button text-primary">{{ label }}</span>
      <span
        v-if="hint"
        :id="hintId"
        class="text-body-sm"
        :class="disabled ? 'text-error' : 'text-secondary'"
      >
        {{ hint }}
      </span>
    </span>
  </label>
</template>
