<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'

import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'

import FormField from './FormField.vue'

/**
 * Date picker drawn like the design's select ("اختر التاريخ" in the placeholder grey + chevron,
 * Figma "Add offer", Nov 30). A transparent native date input covers it, so the OS picker,
 * keyboard and screen readers keep working. Value is an ISO date (yyyy-mm-dd).
 */
const props = defineProps<{ label: string; placeholder: string; min?: string; error?: string }>()
const date = defineModel<string>({ default: '' })
const id = useId()
const input = useTemplateRef<HTMLInputElement>('input')

const display = computed(() => {
  if (!date.value) {
    return props.placeholder
  }
  const [year, month, day] = date.value.split('-')
  return `${day}/${month}/${year}`
})

function openPicker(): void {
  try {
    input.value?.showPicker()
  } catch {
    // showPicker is unsupported or blocked; the native input still opens on its own.
  }
}
</script>

<template>
  <FormField :label="label" :for-id="id" :error="error">
    <span
      class="relative flex h-12 w-full items-center gap-2 rounded-xl border bg-white px-4 transition-colors focus-within:border-accent"
      :class="error ? 'border-error' : 'border-line'"
    >
      <span
        class="flex-1 truncate"
        :class="date ? 'text-body-md text-ink' : 'text-body-md text-placeholder'"
        aria-hidden="true"
        >{{ display }}</span
      >
      <ArrowDownIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
      <input
        :id="id"
        ref="input"
        v-model="date"
        type="date"
        :min="min"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? `${id}-error` : undefined"
        class="absolute inset-0 size-full cursor-pointer opacity-0"
        @click="openPicker"
      />
    </span>
  </FormField>
</template>
