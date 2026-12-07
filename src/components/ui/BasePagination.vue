<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import ArrowLeftIcon from '@/assets/icons/arrow-left-01--stroke-standard.svg'
import ArrowRightIcon from '@/assets/icons/arrow-right-01--stroke-standard.svg'

import { pageItems } from './pageItems'

const props = withDefaults(defineProps<{ total: number; siblings?: number }>(), { siblings: 3 })
const page = defineModel<number>({ default: 1 })
const { t } = useI18n()

/** Phones show fewer page numbers (1 ••• 9 ••• 20) so the bar stays on one line. */
const isPhone = useMediaQuery('(max-width: 639px)')

const items = computed(() => pageItems(page.value, props.total, props.siblings, isPhone.value))

function go(target: number): void {
  page.value = Math.min(props.total, Math.max(1, target))
}

const cell =
  'grid size-10 place-items-center rounded-lg border border-line text-body-md text-secondary transition-colors'
</script>

<template>
  <nav
    :aria-label="t('common.pagination')"
    class="flex flex-wrap items-center justify-center gap-2 sm:gap-[13px]"
  >
    <button
      type="button"
      :class="[
        cell,
        'group bg-white hover:border-accent disabled:cursor-not-allowed disabled:hover:border-line',
      ]"
      :disabled="page <= 1"
      :aria-label="t('common.previous')"
      @click="go(page - 1)"
    >
      <ArrowRightIcon
        class="size-5 group-disabled:opacity-50 ltr:-scale-x-100"
        aria-hidden="true"
      />
    </button>
    <template v-for="(item, index) in items" :key="`${item}-${index}`">
      <span
        v-if="item === 'gap'"
        class="w-5 text-center tracking-widest text-secondary"
        aria-hidden="true"
        >•••</span
      >
      <button
        v-else
        type="button"
        :class="[cell, item === page ? 'bg-accent' : 'bg-white hover:border-accent']"
        :aria-current="item === page ? 'page' : undefined"
        @click="go(item)"
      >
        {{ item }}
      </button>
    </template>
    <button
      type="button"
      :class="[
        cell,
        'group bg-white hover:border-accent disabled:cursor-not-allowed disabled:hover:border-line',
      ]"
      :disabled="page >= total"
      :aria-label="t('common.next')"
      @click="go(page + 1)"
    >
      <ArrowLeftIcon class="size-5 group-disabled:opacity-50 ltr:-scale-x-100" aria-hidden="true" />
    </button>
  </nav>
</template>
