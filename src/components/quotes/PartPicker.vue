<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import CancelIcon from '@/assets/icons/cancel-01--stroke-rounded.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-rounded.svg'
import FormField from '@/components/form/FormField.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { searchParts, type PartSummary } from '@/services/api/catalog'

import type { QuotePart } from './types'

/**
 * Picks one catalog part for a quotation request: the trader types a part number or name, the
 * catalog search answers (or its «هل تقصد هذه؟» suggestions), and the chosen part shows as a box
 * with a button to change it. Quotation requests take catalog parts only (spec 014).
 */
const props = defineProps<{
  label: string
  placeholder?: string
  error?: string
}>()
const part = defineModel<QuotePart | null>({ default: null })
const { t } = useI18n()
const errorMessage = useApiErrorMessage()
const id = useId()
const listId = `${id}-list`

const MIN_LENGTH = 2
const DEBOUNCE_MS = 300

const term = ref('')
const results = ref<PartSummary[]>([])
const isOpen = ref(false)
const isSearching = ref(false)
const searchError = ref('')
const active = ref(-1)
const input = ref<HTMLInputElement | null>(null)

let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

const describedBy = computed(() => (props.error ? `${id}-error` : undefined))

function onInput(): void {
  clearTimeout(timer)
  const search = term.value.trim()
  active.value = -1
  if (search.length < MIN_LENGTH) {
    generation++
    results.value = []
    isOpen.value = false
    isSearching.value = false
    return
  }
  isOpen.value = true
  isSearching.value = true
  timer = setTimeout(() => void runSearch(search), DEBOUNCE_MS)
}

async function runSearch(search: string): Promise<void> {
  const current = ++generation
  searchError.value = ''
  try {
    const found = await searchParts({ search })
    if (current === generation) {
      results.value = found.parts.length ? found.parts : found.suggestions
    }
  } catch (caught) {
    if (current === generation) {
      results.value = []
      searchError.value = errorMessage(caught)
    }
  } finally {
    if (current === generation) {
      isSearching.value = false
    }
  }
}

function choose(found: PartSummary): void {
  part.value = {
    id: found.id,
    number: found.number,
    name: found.name,
    details: [found.brand, found.type_label, found.origin].filter(Boolean).join(' · '),
  }
  term.value = ''
  results.value = []
  isOpen.value = false
}

function clear(): void {
  part.value = null
  // The input comes back on the next render: focus it so the trader can type the new part.
  setTimeout(() => input.value?.focus())
}

function onKeydown(event: KeyboardEvent): void {
  if (!isOpen.value || !results.value.length) {
    return
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    active.value = (active.value + step + results.value.length) % results.value.length
  } else if (event.key === 'Enter' && active.value >= 0) {
    event.preventDefault()
    const found = results.value[active.value]
    if (found) {
      choose(found)
    }
  } else if (event.key === 'Escape') {
    isOpen.value = false
  }
}

function onBlur(): void {
  isOpen.value = false
}

function onFocus(): void {
  isOpen.value = term.value.trim().length >= MIN_LENGTH
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <FormField :label="label" :error="error" :for-id="id">
    <div
      v-if="part"
      class="flex min-h-12 items-center justify-between gap-3 rounded-xl border bg-surface px-4 py-2"
      :class="error ? 'border-error' : 'border-line'"
    >
      <div class="flex min-w-0 flex-col">
        <span :id="id" class="truncate text-body-sm text-ink">{{ part.name }}</span>
        <span class="truncate text-caption text-secondary">
          <bdi dir="ltr">{{ part.number }}</bdi>
          <template v-if="part.details"> · {{ part.details }}</template>
        </span>
      </div>
      <button
        type="button"
        class="grid size-8 shrink-0 place-items-center rounded-lg text-secondary transition-colors hover:bg-error/10 hover:text-error"
        :aria-label="t('quotes.request.changePart', { part: part.name })"
        @click="clear"
      >
        <CancelIcon class="size-4" aria-hidden="true" />
      </button>
    </div>
    <div v-else class="relative">
      <div
        class="flex h-12 items-center gap-2 rounded-xl border bg-white px-4 transition-colors focus-within:border-accent"
        :class="error ? 'border-error' : 'border-line'"
      >
        <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
        <input
          :id="id"
          ref="input"
          v-model="term"
          type="text"
          enterkeyhint="search"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          :aria-expanded="isOpen"
          :aria-controls="listId"
          :aria-activedescendant="active >= 0 ? `${listId}-${active}` : undefined"
          :aria-invalid="Boolean(error) || undefined"
          :aria-describedby="describedBy"
          :placeholder="placeholder"
          class="h-full min-w-0 flex-1 bg-transparent text-body-md text-ink outline-none placeholder:font-label placeholder:text-label placeholder:leading-5 placeholder:text-secondary/50"
          @input="onInput"
          @keydown="onKeydown"
          @focus="onFocus"
          @blur="onBlur"
        />
      </div>
      <div
        v-show="isOpen"
        class="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-lg"
      >
        <p v-if="isSearching" class="p-3 text-body-sm text-secondary" role="status">
          {{ t('quotes.request.searching') }}
        </p>
        <p v-else-if="searchError" class="p-3 text-body-sm text-error" role="alert">
          {{ searchError }}
        </p>
        <p v-else-if="!results.length" class="p-3 text-body-sm text-secondary" role="status">
          {{ t('quotes.request.noParts') }}
        </p>
        <ul :id="listId" role="listbox" :aria-label="label">
          <li
            v-for="(found, index) in isSearching || searchError ? [] : results"
            :id="`${listId}-${index}`"
            :key="found.id"
            role="option"
            :aria-selected="index === active"
            class="flex cursor-pointer flex-col gap-0.5 rounded-lg px-3 py-2"
            :class="index === active ? 'bg-surface' : 'hover:bg-surface'"
            @mousedown.prevent="choose(found)"
            @mouseenter="active = index"
          >
            <span class="text-body-sm text-ink">{{ found.name }}</span>
            <span class="text-caption text-secondary">
              <bdi dir="ltr">{{ found.number }}</bdi> · {{ found.brand }} ·
              {{ found.type_label }}
            </span>
          </li>
        </ul>
      </div>
    </div>
  </FormField>
</template>
