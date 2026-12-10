<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import DiscardIcon from '@/assets/icons/alert-02--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import CancelIcon from '@/assets/icons/cancel-01--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-rounded.svg'
import TimeIcon from '@/assets/icons/time-04--stroke-standard.svg'

import FocusPageHeader from '@/components/dashboard/products/FocusPageHeader.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { useDateTime } from '@/composables/useDateTime'
import { ApiError } from '@/services/api/client'
import {
  confirmImport,
  discardImport,
  fetchImport,
  fetchImportRows,
  importedCount,
  isImportBusy,
  removeImportRow,
  type CatalogImport,
  type ImportReviewRefusal,
  type ImportReviewRow,
  type ImportSummary,
} from '@/services/api/supplier/products'
import { amount } from '@/services/api/types'

/**
 * "مراجعة نتائج Excel" (976:9925) for an uploaded file (`?import=<id>`, 025 §12, C-261). The upload
 * only reads the file: this page follows it (`GET supplier/offers/imports/{id}` every few seconds)
 * until it waits in `review`, then lists its rows (`…/rows`, 50 a page, the refused ones first and
 * in red with their reason, every row with its warnings). The supplier removes the rows it does not
 * want, then «تأكيد واضافة» applies the valid ones left: the page follows the file again until it
 * is `completed` (what was added, and the rows refused) or `failed`. «إلغاء الملف» discards it; an
 * unconfirmed review is discarded by itself at `expires_at`, after which the API refuses every
 * step (`409 not_in_review`).
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const errorMessage = useApiErrorMessage()
const { formatDeadline } = useDateTime()

const POLL_DELAY = 3_000

type Phase =
  | 'loading'
  | 'missing'
  | 'error'
  | 'reading'
  | 'review'
  | 'expired'
  | 'applying'
  | 'completed'
  | 'failed'
  | 'discarded'

const state = ref<'loading' | 'missing' | 'error' | 'ready'>('loading')
const loadError = ref('')
const job = ref<CatalogImport | null>(null)
/** The API refused a step on a file still in `review`: its review period is over. */
const isExpired = ref(false)

const rows = ref<ImportReviewRow[]>([])
const rowsPage = ref(1)
const lastPage = ref(1)
const hasRows = ref(false)
const isRowsLoading = ref(false)
const rowsError = ref('')

/** Why the last removal, confirmation or discard did not go through. */
const actionError = ref('')
/** The line being removed. */
const removing = ref<number | null>(null)
const isConfirming = ref(false)
const isDiscarding = ref(false)
const isDiscardOpen = ref(false)

const isSuccessOpen = ref(false)
const success = ref<{ message: string; description?: string; review: boolean }>({
  message: '',
  review: false,
})

let importId: number | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0
let rowsGeneration = 0
let isActive = true
/** Confirmed from this page: a clean result is announced, then back to the list. */
let confirmedHere = false

const phase = computed<Phase>(() => {
  if (state.value !== 'ready') {
    return state.value
  }
  if (!job.value) {
    return 'loading'
  }
  const { status, confirmed_at: confirmedAt } = job.value
  if (status === 'queued' || status === 'processing') {
    return confirmedAt ? 'applying' : 'reading'
  }
  if (status === 'review') {
    return isExpired.value ? 'expired' : 'review'
  }
  return status
})

const summary = computed<ImportSummary>(() => job.value?.summary ?? {})

/** `afterRefusal`: the API refused a review step, so a file still in `review` has expired. */
async function load(afterRefusal = false): Promise<void> {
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
    if (afterRefusal && answer.status === 'review') {
      isExpired.value = true
    }
    show(answer)
  } catch (caught) {
    if (current === generation) {
      loadError.value = errorMessage(caught)
      state.value = 'error'
    }
  }
}

/** Takes the file as the API sent it, and what follows from where it stands. */
function show(answer: CatalogImport): void {
  if (!isActive) {
    return
  }
  const wasInReview = phase.value === 'review'
  // A newer answer than any poll still on its way.
  generation++
  clearTimeout(timer)
  job.value = answer
  state.value = 'ready'
  if (isImportBusy(answer)) {
    timer = setTimeout(() => void load(), POLL_DELAY)
  } else if (phase.value === 'review' && !wasInReview) {
    void loadRows()
  } else if (answer.status === 'completed' && confirmedHere) {
    announce(answer)
  }
}

async function loadRows(): Promise<void> {
  if (importId === null) {
    return
  }
  const current = ++rowsGeneration
  isRowsLoading.value = true
  rowsError.value = ''
  try {
    const answer = await fetchImportRows(importId, { page: rowsPage.value })
    if (current !== rowsGeneration) {
      return
    }
    lastPage.value = Math.max(1, answer.meta.last_page)
    if (!answer.rows.length && rowsPage.value > lastPage.value) {
      // The last rows of this page were removed: the page before it (the watcher loads it).
      rowsPage.value = lastPage.value
      return
    }
    rows.value = answer.rows
    hasRows.value = true
    isRowsLoading.value = false
  } catch (caught) {
    if (current !== rowsGeneration) {
      return
    }
    isRowsLoading.value = false
    if (isRefusal(caught, 'not_in_review')) {
      void load(true)
    } else {
      rowsError.value = errorMessage(caught)
    }
  }
}

watch(rowsPage, () => void loadRows())

/**
 * The API's labels (the file's status, the rows' types, the reasons and warnings) come in the UI
 * language: read the file again when it changes, and the rows of the page under review.
 */
watch(locale, () => {
  const wasInReview = phase.value === 'review'
  void load()
  if (wasInReview) {
    void loadRows()
  }
})

function isRefusal(caught: unknown, code: ImportReviewRefusal): boolean {
  return caught instanceof ApiError && caught.code === code
}

/** A review step the API refused: the page follows the file where it is now. */
function onRefused(caught: unknown): void {
  if (isRefusal(caught, 'not_in_review')) {
    void load(true)
    return
  }
  if (isRefusal(caught, 'row_not_found')) {
    // Removed already (another tab): fresh counters and rows.
    void load()
    void loadRows()
    return
  }
  actionError.value = errorMessage(caught)
  if (isRefusal(caught, 'nothing_to_apply')) {
    void load()
  }
}

async function removeRow(line: number): Promise<void> {
  if (importId === null || removing.value !== null) {
    return
  }
  removing.value = line
  actionError.value = ''
  try {
    const { data } = await removeImportRow(importId, line)
    rows.value = rows.value.filter((row) => row.row !== line)
    show(data)
    await loadRows()
  } catch (caught) {
    onRefused(caught)
  } finally {
    removing.value = null
  }
}

const canConfirm = computed(
  () =>
    phase.value === 'review' &&
    (summary.value.valid ?? 0) > 0 &&
    removing.value === null &&
    !isDiscarding.value,
)

async function confirm(): Promise<void> {
  if (importId === null || !canConfirm.value || isConfirming.value) {
    return
  }
  isConfirming.value = true
  actionError.value = ''
  try {
    const { data } = await confirmImport(importId)
    confirmedHere = true
    show(data)
  } catch (caught) {
    onRefused(caught)
  } finally {
    isConfirming.value = false
  }
}

async function discard(): Promise<void> {
  isDiscardOpen.value = false
  if (importId === null || isDiscarding.value) {
    return
  }
  isDiscarding.value = true
  actionError.value = ''
  try {
    const { data } = await discardImport(importId)
    show(data)
    success.value = { message: t('dashboard.products.excelReview.discarded'), review: false }
    isSuccessOpen.value = true
  } catch (caught) {
    onRefused(caught)
  } finally {
    isDiscarding.value = false
  }
}

/**
 * Everything kept was added: «تم الاضافة بنجاح» (with the new parts the admin reviews first), then
 * back to the list. With refused rows the page stays on the result, which lists them.
 */
function announce(answer: CatalogImport): void {
  confirmedHere = false
  if ((answer.summary?.rejected ?? 0) > 0 || importedCount(answer) === 0) {
    return
  }
  const newParts = answer.summary?.new_parts ?? 0
  success.value = {
    message: t('dashboard.products.addedSuccess'),
    description: newParts
      ? t('dashboard.products.excelReview.pendingParts', { count: newParts })
      : undefined,
    review: newParts > 0,
  }
  isSuccessOpen.value = true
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
  isActive = false
  generation++
  rowsGeneration++
  clearTimeout(timer)
})

/**
 * The refused lines, by number, when this page holds all of them (they come first, 50 a page);
 * otherwise only how many there are.
 */
const invalidLine = computed(() => {
  const count = summary.value.invalid ?? 0
  const lines = rows.value.filter((row) => row.status === 'invalid').map((row) => row.row)
  return lines.length === count
    ? t('dashboard.products.excelErrors', { rows: lines.join(', ') })
    : t('dashboard.products.excelReview.invalidCount', { count })
})

/** A blank quantity: cleared on the offer an `update` row changes when the file has the column. */
function quantityNote(row: ImportReviewRow): string {
  if (row.action === 'update') {
    return row.quantity_given
      ? t('dashboard.products.excelReview.quantityCleared')
      : t('dashboard.products.excelReview.quantityKept')
  }
  return t('dashboard.products.quantityUnset')
}

const imported = computed(() => (job.value ? importedCount(job.value) : 0))
const rowErrors = computed(() => [...(job.value?.row_errors ?? [])].sort((a, b) => a.row - b.row))
const rowWarnings = computed(() =>
  [...(job.value?.row_warnings ?? [])].sort((a, b) => a.row - b.row),
)
const isWorking = computed(() => ['loading', 'reading', 'applying'].includes(phase.value))
const showsReviewActions = computed(() => isWorking.value || phase.value === 'review')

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
        <div v-if="showsReviewActions" class="flex flex-wrap items-center gap-3">
          <BaseButton
            v-if="phase === 'review'"
            variant="soft"
            :loading="isDiscarding"
            :disabled="isConfirming || removing !== null"
            @click="isDiscardOpen = true"
            >{{ t('dashboard.products.excelReview.discard') }}</BaseButton
          >
          <BaseButton
            class="px-10"
            :loading="isConfirming || isWorking"
            :disabled="!canConfirm"
            @click="confirm"
            >{{ t('dashboard.products.confirmAdd') }}</BaseButton
          >
        </div>
        <BaseButton v-else variant="soft" :to="{ name: 'dashboard-products' }">{{
          t('dashboard.products.excelReview.backToParts')
        }}</BaseButton>
      </template>
    </FocusPageHeader>

    <section
      class="flex flex-col gap-6 rounded-3xl bg-white p-5 shadow-card sm:p-8"
      aria-labelledby="excel-count"
    >
      <div
        v-if="phase === 'error' || phase === 'missing'"
        class="flex flex-col items-center gap-4 p-8 text-center"
        role="alert"
      >
        <p id="excel-count" class="flex items-center gap-2 text-body-md text-ink">
          <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
          {{ phase === 'missing' ? t('dashboard.products.excelMissing') : loadError }}
        </p>
        <BaseButton v-if="phase === 'error'" variant="outline" @click="retry">{{
          t('dashboard.products.retry')
        }}</BaseButton>
      </div>

      <p v-else-if="isWorking" id="excel-count" class="text-body-md text-secondary" role="status">
        {{
          phase === 'applying'
            ? t('dashboard.products.excelReview.applying')
            : t('dashboard.products.excelProcessing')
        }}
      </p>

      <p
        v-else-if="phase === 'failed' || phase === 'expired' || phase === 'discarded'"
        id="excel-count"
        class="flex items-center gap-2 text-body-md"
        :class="phase === 'discarded' ? 'text-secondary' : 'text-error'"
        :role="phase === 'discarded' ? undefined : 'alert'"
      >
        <AlertIcon v-if="phase !== 'discarded'" class="size-5 shrink-0" aria-hidden="true" />
        <template v-if="phase === 'failed'">{{ summary.failure ?? job?.status_label }}</template>
        <template v-else-if="phase === 'expired'">{{
          t('dashboard.products.excelReview.expired')
        }}</template>
        <template v-else>{{ t('dashboard.products.excelReview.discardedNote') }}</template>
      </p>

      <template v-else-if="phase === 'completed'">
        <div class="flex flex-col gap-2">
          <p id="excel-count" class="text-body-md text-primary">
            {{
              imported
                ? t('dashboard.products.excelCount', { count: imported })
                : t('dashboard.products.excelReview.nothingAdded')
            }}
          </p>
          <ul class="flex flex-wrap gap-x-6 gap-y-1 text-body-sm text-secondary">
            <li>
              {{ t('dashboard.products.excelReview.created', { count: summary.created ?? 0 }) }}
            </li>
            <li>
              {{ t('dashboard.products.excelReview.updated', { count: summary.updated ?? 0 }) }}
            </li>
            <li v-if="summary.new_parts">
              {{ t('dashboard.products.excelReview.pendingParts', { count: summary.new_parts }) }}
            </li>
            <li v-if="summary.rejected" class="text-error">
              {{ t('dashboard.products.excelReview.rejected', { count: summary.rejected }) }}
            </li>
          </ul>
        </div>
        <section
          v-if="rowErrors.length"
          class="flex flex-col gap-2"
          aria-labelledby="excel-refused"
        >
          <h2 id="excel-refused" class="text-h4 text-ink">
            {{ t('dashboard.products.excelReview.rejectedTitle') }}
          </h2>
          <ul class="-mx-3 flex flex-col">
            <li
              v-for="entry in rowErrors"
              :key="`error-${entry.row}`"
              class="flex flex-col gap-1 border-b border-line p-4 sm:flex-row sm:items-center sm:gap-6"
            >
              <span class="shrink-0 text-body-sm text-ink tabular-nums">{{
                t('dashboard.products.excelReview.rowNumber', { row: entry.row })
              }}</span>
              <span class="shrink-0 text-body-sm text-error rtl:text-right" dir="ltr">{{
                entry.number
              }}</span>
              <span class="text-body-sm text-error">{{ entry.reason }}</span>
            </li>
          </ul>
        </section>
        <section
          v-if="rowWarnings.length"
          class="flex flex-col gap-2"
          aria-labelledby="excel-warned"
        >
          <h2 id="excel-warned" class="text-h4 text-ink">
            {{ t('dashboard.products.excelReview.warningsTitle') }}
          </h2>
          <ul class="-mx-3 flex flex-col">
            <li
              v-for="entry in rowWarnings"
              :key="`warning-${entry.row}-${entry.warning}`"
              class="flex flex-col gap-1 border-b border-line p-4 sm:flex-row sm:items-center sm:gap-6"
            >
              <span class="shrink-0 text-body-sm text-ink tabular-nums">{{
                t('dashboard.products.excelReview.rowNumber', { row: entry.row })
              }}</span>
              <span class="shrink-0 text-body-sm text-ink rtl:text-right" dir="ltr">{{
                entry.number
              }}</span>
              <span class="text-body-sm text-warning">{{ entry.warning }}</span>
            </li>
          </ul>
        </section>
      </template>

      <template v-else>
        <div class="flex flex-col gap-2">
          <p class="flex flex-wrap items-center gap-x-6 gap-y-1 text-body-md">
            <span id="excel-count" class="text-primary">
              {{ t('dashboard.products.excelReview.ready', { count: summary.valid ?? 0 }) }}
            </span>
            <span v-if="summary.invalid" class="text-error">{{ invalidLine }}</span>
          </p>
          <p v-if="summary.invalid" class="text-body-sm text-secondary">
            {{ t('dashboard.products.excelReview.invalidHint') }}
          </p>
          <p v-if="summary.new_parts" class="text-body-sm text-secondary">
            {{ t('dashboard.products.excelReview.newParts', { count: summary.new_parts }) }}
          </p>
          <p v-if="job?.expires_at" class="flex items-center gap-2 text-body-sm text-secondary">
            <TimeIcon class="size-4 shrink-0" aria-hidden="true" />
            {{
              t('dashboard.products.excelReview.expiresAt', {
                date: formatDeadline(job.expires_at),
              })
            }}
          </p>
        </div>
        <p v-if="actionError" class="flex items-center gap-2 text-body-sm text-error" role="alert">
          <AlertIcon class="size-5 shrink-0" aria-hidden="true" />
          {{ actionError }}
        </p>

        <div v-if="rowsError" class="flex flex-col items-center gap-4 p-8 text-center" role="alert">
          <p class="flex items-center gap-2 text-body-md text-ink">
            <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
            {{ rowsError }}
          </p>
          <BaseButton variant="outline" @click="loadRows">{{
            t('dashboard.products.retry')
          }}</BaseButton>
        </div>
        <p v-else-if="!hasRows" class="text-body-md text-secondary" role="status">
          {{ t('dashboard.products.excelReview.loadingRows') }}
        </p>
        <p v-else-if="!rows.length" class="text-body-md text-secondary">
          {{ t('dashboard.products.excelReview.empty') }}
        </p>
        <ul v-else class="-mx-3 flex flex-col" :aria-busy="isRowsLoading || undefined">
          <li
            v-for="row in rows"
            :key="row.row"
            class="flex flex-col gap-2 border-b border-line p-4 transition-colors hover:bg-surface md:grid md:min-h-[69px] md:grid-cols-[2rem_1.2fr_2fr_0.7fr_0.7fr_1fr_36px] md:items-center md:gap-x-6 md:gap-y-2 xl:grid-cols-[24px_178px_260px_99px_80px_156px_36px] xl:gap-x-12"
          >
            <span :class="cell">
              <span :class="cellLabel">#</span>
              <span class="text-body-sm text-ink tabular-nums">{{ row.row }}</span>
            </span>
            <!-- Phones: label and value per row; from md the values sit in columns, proportional
              until xl where the design's pixel widths fit. -->
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.partNumber') }}</span>
              <span
                class="text-body-sm break-all rtl:text-right"
                :class="row.status === 'invalid' ? 'text-error' : 'text-ink'"
                dir="ltr"
                >{{ row.number || '—' }}</span
              >
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.name') }}</span>
              <span class="text-body-sm text-ink">{{ row.name || '—' }}</span>
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.type') }}</span>
              <span class="text-body-sm text-ink">{{ row.type_label || row.type || '—' }}</span>
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.quantity') }}</span>
              <span v-if="row.quantity !== null" class="text-body-sm text-ink tabular-nums">{{
                row.quantity
              }}</span>
              <span
                v-else
                class="text-body-sm"
                :class="
                  row.action === 'update' && row.quantity_given ? 'text-warning' : 'text-secondary'
                "
                >{{ quantityNote(row) }}</span
              >
            </span>
            <span :class="cell">
              <span :class="cellLabel">{{ t('dashboard.products.columns.price') }}</span>
              <PriceTag
                v-if="row.price !== null"
                :amount="amount(row.price)"
                decimals
                class="text-h4 text-ink"
              />
              <span v-else class="text-body-sm text-secondary">—</span>
            </span>
            <button
              type="button"
              class="grid size-9 place-items-center self-end rounded-lg bg-surface p-2 text-error transition-colors hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50 md:self-auto"
              :aria-label="t('dashboard.products.deleteRow', { row: row.row })"
              :aria-busy="removing === row.row || undefined"
              :disabled="removing !== null || isConfirming || isDiscarding"
              @click="removeRow(row.row)"
            >
              <DeleteIcon class="size-5" aria-hidden="true" />
            </button>
            <div
              v-if="row.error || row.warnings.length || row.action"
              class="flex flex-col items-start gap-1 md:col-span-full"
            >
              <p v-if="row.error" class="flex items-start gap-2 text-caption text-error">
                <AlertIcon class="size-4 shrink-0" aria-hidden="true" />
                {{ row.error }}
              </p>
              <p
                v-for="warning in row.warnings"
                :key="warning"
                class="flex items-start gap-2 text-caption text-warning"
              >
                <AlertIcon class="size-4 shrink-0" aria-hidden="true" />
                {{ warning }}
              </p>
              <span
                v-if="row.action"
                class="rounded-full px-2 py-0.5 text-caption"
                :class="
                  row.action === 'new_part'
                    ? 'bg-orange/10 text-orange'
                    : 'bg-surface text-secondary'
                "
                >{{ t(`dashboard.products.excelReview.action.${row.action}`) }}</span
              >
            </div>
          </li>
        </ul>
        <BasePagination
          v-if="lastPage > 1"
          v-model="rowsPage"
          :total="lastPage"
          class="self-center"
        />
      </template>
    </section>

    <BaseModal
      v-model:open="isDiscardOpen"
      tone="surface"
      panel-class="max-w-[385px] rounded-2xl px-6 py-12"
      close-class="hidden"
      labelled-by="discard-import-title"
    >
      <button
        type="button"
        class="absolute start-2 top-2 grid size-[34px] place-items-center rounded-xl border border-line p-2 text-primary hover:border-accent"
        :aria-label="t('common.close')"
        @click="isDiscardOpen = false"
      >
        <CancelIcon class="size-4" aria-hidden="true" />
      </button>
      <div class="flex flex-col items-center gap-8">
        <div class="flex flex-col items-center gap-4 text-center">
          <span class="grid size-14 place-items-center rounded-full bg-error/10 text-error">
            <DiscardIcon class="size-8" aria-hidden="true" />
          </span>
          <div class="flex flex-col gap-2">
            <h2 id="discard-import-title" class="text-h4 text-secondary">
              {{ t('dashboard.products.excelReview.discardTitle') }}
            </h2>
            <p class="text-body-sm text-secondary">
              {{ t('dashboard.products.excelReview.discardHint') }}
            </p>
          </div>
        </div>
        <div class="grid w-full grid-cols-2 gap-6">
          <BaseButton block @click="discard">{{ t('dashboard.products.delete.yes') }}</BaseButton>
          <BaseButton variant="soft" block @click="isDiscardOpen = false">{{
            t('dashboard.products.delete.no')
          }}</BaseButton>
        </div>
      </div>
    </BaseModal>

    <ProductsSuccessModal
      v-model:open="isSuccessOpen"
      :message="success.message"
      :description="success.description"
      :tone="success.review ? 'review' : 'success'"
      :duration="success.review ? 2600 : 1600"
      @closed="router.push({ name: 'dashboard-products' })"
    />
  </div>
</template>
