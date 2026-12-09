<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-rounded.svg'

import FocusPageHeader from '@/components/dashboard/products/FocusPageHeader.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { fetchImport, isImportDone, type CatalogImport } from '@/services/api/supplier/products'

/**
 * "مراجعة نتائج Excel" (976:9925) for an uploaded file (`?import=<id>`). The API has no preview:
 * the file was imported as soon as it was uploaded, in the background. This page follows it
 * (`GET supplier/offers/imports/{id}` every few seconds until `completed` or `failed`) and shows
 * the API's result: how many rows the file had, the rows it refused (red, listed on top) and those
 * it imported with a warning, by their line in the sheet. The API sends no name, type, quantity or
 * price per row, so those cells stay empty; the reason is the row's tooltip. A refused row can be
 * cleared from the list (it was never imported); an imported row cannot be taken out of the import.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()

const PAGE_SIZE = 10
const POLL_DELAY = 3_000
const page = ref(1)
const isSuccessOpen = ref(false)
const state = ref<'loading' | 'missing' | 'error' | 'ready'>('loading')
const loadError = ref('')
const job = ref<CatalogImport | null>(null)
/** Refused rows the supplier cleared from the list. */
const cleared = ref<number[]>([])

interface ReviewRow {
  /** The line in the sheet (the heading is line 1), as the API reports it. */
  number: number
  partNumber: string
  invalid: boolean
  /** The API's reason (refused) or warning (imported). */
  note: string
}

let importId: number | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

async function load(): Promise<void> {
  if (importId === null) {
    return
  }
  const current = ++generation
  clearTimeout(timer)
  try {
    const answer = await fetchImport(importId)
    if (current !== generation) {
      return
    }
    job.value = answer
    state.value = 'ready'
    if (!isImportDone(answer)) {
      timer = setTimeout(load, POLL_DELAY)
    }
  } catch (caught) {
    if (current === generation) {
      loadError.value = errorMessage(caught)
      state.value = 'error'
    }
  }
}

function retry(): void {
  state.value = 'loading'
  void load()
}

onMounted(() => {
  const id = Number(route.query.import)
  importId = Number.isInteger(id) && id > 0 ? id : null
  if (importId === null) {
    state.value = 'missing'
    return
  }
  void load()
})
onBeforeUnmount(() => {
  generation++
  clearTimeout(timer)
})

const isProcessing = computed(
  () => state.value === 'loading' || (job.value !== null && !isImportDone(job.value)),
)
const failure = computed(() =>
  job.value?.status === 'failed' ? (job.value.summary?.failure ?? job.value.status_label) : '',
)

const rows = computed<ReviewRow[]>(() => {
  const refused = (job.value?.row_errors ?? [])
    .filter((entry) => !cleared.value.includes(entry.row))
    .map((entry) => ({
      number: entry.row,
      partNumber: entry.number,
      invalid: true,
      note: entry.reason,
    }))
  const warned = (job.value?.row_warnings ?? []).map((entry) => ({
    number: entry.row,
    partNumber: entry.number,
    invalid: false,
    note: entry.warning,
  }))
  return [...refused, ...warned].sort((a, b) => a.number - b.number)
})
const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))
const visible = computed(() =>
  rows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)
const invalidNumbers = computed(() =>
  rows.value.filter((row) => row.invalid).map((row) => row.number),
)

function removeRow(number: number): void {
  cleared.value = [...cleared.value, number]
  page.value = Math.min(page.value, totalPages.value)
}

/** The import is done: the supplier goes back to the list, told so when any row got in. */
function confirm(): void {
  const summary = job.value?.summary
  if ((summary?.rows ?? 0) > (summary?.rejected ?? 0)) {
    isSuccessOpen.value = true
  } else {
    router.push({ name: 'dashboard-products' })
  }
}

/** Phone: label and value on one row; md: the bare value in its column. */
const cell = 'flex items-center justify-between gap-4 md:contents'
const cellLabel = 'text-body-sm text-secondary md:hidden'
</script>

<template>
  <div class="page-container">
    <FocusPageHeader
      :title="t('dashboard.products.excelReviewTitle')"
      :back="{ name: 'dashboard-products' }"
    >
      <template #action>
        <BaseButton
          class="px-10"
          :loading="state === 'ready' && isProcessing"
          :disabled="state !== 'ready' || Boolean(failure)"
          @click="confirm"
          >{{ t('dashboard.products.confirmAdd') }}</BaseButton
        >
      </template>
    </FocusPageHeader>

    <section
      class="flex flex-col gap-6 rounded-3xl bg-white p-5 shadow-card sm:p-8"
      aria-labelledby="excel-count"
    >
      <div
        v-if="state === 'error' || state === 'missing'"
        class="flex flex-col items-center gap-4 p-8 text-center"
        role="alert"
      >
        <p id="excel-count" class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ state === 'missing' ? t('dashboard.products.excelMissing') : loadError }}
        </p>
        <BaseButton v-if="state === 'error'" variant="outline" @click="retry">{{
          t('dashboard.products.retry')
        }}</BaseButton>
      </div>
      <p
        v-else-if="isProcessing"
        id="excel-count"
        class="text-body-md text-secondary"
        role="status"
      >
        {{ t('dashboard.products.excelProcessing') }}
      </p>
      <template v-else>
        <p class="flex flex-wrap items-center gap-x-6 gap-y-1 text-body-md">
          <span id="excel-count" class="text-primary">
            {{ t('dashboard.products.excelCount', { count: job?.summary?.rows ?? 0 }) }}
          </span>
          <span v-if="invalidNumbers.length" class="text-error" role="alert">
            {{ t('dashboard.products.excelErrors', { rows: invalidNumbers.join(', ') }) }}
          </span>
        </p>
        <p v-if="failure" class="text-body-md text-error" role="alert">{{ failure }}</p>
        <ul v-if="rows.length" class="-mx-3 flex flex-col">
          <li
            v-for="row in visible"
            :key="`${row.number}-${row.invalid}`"
            :title="row.note"
            class="flex flex-col gap-2 border-b border-line p-4 transition-colors hover:bg-surface md:grid md:min-h-[69px] md:grid-cols-[2rem_1.2fr_2fr_0.7fr_0.7fr_1fr_36px] md:items-center md:gap-6 xl:grid-cols-[24px_178px_260px_99px_80px_156px_36px] xl:gap-12"
          >
            <span :class="cell">
              <span :class="cellLabel">#</span>
              <span class="text-body-sm text-ink tabular-nums">{{ row.number }}</span>
            </span>
            <!-- Phones: label and value per row; from md the values sit in columns, proportional
              until xl where the design's pixel widths fit. -->
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.partNumber') }}</span>
              <span
                class="text-body-sm rtl:text-right"
                :class="row.invalid ? 'text-error' : 'text-ink'"
                dir="ltr"
                >{{ row.partNumber }}</span
              >
            </span>
            <span class="sr-only">{{ row.note }}</span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.name') }}</span>
              <span class="text-body-sm text-secondary">—</span>
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.type') }}</span>
              <span class="text-body-sm text-secondary">—</span>
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.quantity') }}</span>
              <span class="text-body-sm text-secondary">—</span>
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.price') }}</span>
              <span class="text-body-sm text-secondary">—</span>
            </span>
            <button
              v-if="row.invalid"
              type="button"
              class="grid size-9 place-items-center self-end rounded-lg bg-surface p-2 text-error transition-colors hover:bg-error/10 md:self-auto"
              :aria-label="t('dashboard.products.deleteRow', { row: row.number })"
              @click="removeRow(row.number)"
            >
              <DeleteIcon class="size-5" aria-hidden="true" />
            </button>
            <span v-else class="hidden md:block" aria-hidden="true" />
          </li>
        </ul>
        <BasePagination
          v-if="totalPages > 1"
          v-model="page"
          :total="totalPages"
          class="self-center"
        />
      </template>
    </section>

    <ProductsSuccessModal
      v-model:open="isSuccessOpen"
      :message="t('dashboard.products.addedSuccess')"
      @closed="router.push({ name: 'dashboard-products' })"
    />
  </div>
</template>
