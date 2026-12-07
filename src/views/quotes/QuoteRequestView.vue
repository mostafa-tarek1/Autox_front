<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AddIcon from '@/assets/icons/add-01--stroke-standard.svg'
import AlertIcon from '@/assets/icons/alert-circle--stroke-rounded.svg'
import DeleteIcon from '@/assets/icons/delete-01--stroke-standard.svg'
import InfoIcon from '@/assets/icons/information-circle--solid-rounded.svg'
import PageHero from '@/components/layout/PageHero.vue'
import PartPicker from '@/components/quotes/PartPicker.vue'
import QuoteSuccessModal from '@/components/quotes/QuoteSuccessModal.vue'
import type { QuotePart } from '@/components/quotes/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import QuantityStepper from '@/components/ui/QuantityStepper.vue'
import { useApiErrorMessage } from '@/composables/useApiErrorMessage'
import { ApiError } from '@/services/api/client'
import { previewRfq, sendRfq, type RfqLine, type RfqPreview } from '@/services/api/rfqs'

/**
 * Request a quotation from suppliers (Figma 669:17145). Each line is a catalog part and a quantity
 * (1 to 20 lines, 1 to 999 each). While the trader picks parts, a preview says how many suppliers
 * offer all of them: the request goes to those only, and cannot be sent when there are none.
 */
const MAX_ROWS = 20
const MAX_QUANTITY = 999
const PREVIEW_DEBOUNCE_MS = 400

const { t } = useI18n()
const errorMessage = useApiErrorMessage()

interface RequestRow {
  id: number
  part: QuotePart | null
  quantity: number
}

let nextId = 1
const rows = reactive<RequestRow[]>([{ id: nextId++, part: null, quantity: 1 }])
const submitted = ref(false)
const isSubmitting = ref(false)
const showSuccess = ref(false)
const formError = ref('')
/** Server errors per line (`items.N.part_id`, `items.N.quantity`), by row id. */
const serverErrors = ref<Record<number, string>>({})

const preview = ref<RfqPreview | null>(null)
const isPreviewing = ref(false)

const lines = computed<RfqLine[]>(() =>
  rows.flatMap((row) => (row.part ? [{ part_id: row.part.id, quantity: row.quantity }] : [])),
)

const blockingIds = computed(() => new Set(preview.value?.blocking_parts.map((part) => part.id)))

const rowErrors = computed(() => {
  const seen = new Set<number>()
  return rows.map((row) => {
    if (!row.part) {
      return submitted.value ? t('quotes.request.errors.part') : undefined
    }
    if (seen.has(row.part.id)) {
      return t('quotes.request.errors.duplicate')
    }
    seen.add(row.part.id)
    if (blockingIds.value.has(row.part.id)) {
      return t('quotes.request.errors.noSupplier')
    }
    return serverErrors.value[row.id]
  })
})

const hasDuplicates = computed(
  () => new Set(lines.value.map((line) => line.part_id)).size < lines.value.length,
)
const noSuppliers = computed(() => preview.value !== null && preview.value.eligible_suppliers === 0)

function addRow(): void {
  if (rows.length < MAX_ROWS) {
    rows.push({ id: nextId++, part: null, quantity: 1 })
  }
}

function removeRow(index: number): void {
  rows.splice(index, 1)
}

/**
 * The preview reads the parts only: every supplier with an active offer on all of them counts,
 * whatever the quantity. Read again whenever the set of parts changes.
 */
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewGeneration = 0

const partsKey = computed(() =>
  lines.value
    .map((line) => line.part_id)
    .sort((a, b) => a - b)
    .join(','),
)

watch(partsKey, (key) => {
  clearTimeout(previewTimer)
  const current = ++previewGeneration
  serverErrors.value = {}
  if (!key || hasDuplicates.value) {
    preview.value = null
    isPreviewing.value = false
    return
  }
  isPreviewing.value = true
  previewTimer = setTimeout(async () => {
    try {
      const result = await previewRfq(lines.value)
      if (current === previewGeneration) {
        preview.value = result
      }
    } catch {
      // The preview only informs; sending checks again and says what is wrong.
      if (current === previewGeneration) {
        preview.value = null
      }
    } finally {
      if (current === previewGeneration) {
        isPreviewing.value = false
      }
    }
  }, PREVIEW_DEBOUNCE_MS)
})

onBeforeUnmount(() => clearTimeout(previewTimer))

/** `items.3.part_id` → the 4th picked line's row. */
function readLineErrors(error: ApiError): Record<number, string> {
  const picked = rows.filter((row) => row.part)
  const errors: Record<number, string> = {}
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    const match = /^items\.(\d+)\./.exec(field)
    const row = match ? picked[Number(match[1])] : undefined
    if (row && messages[0]) {
      errors[row.id] ??= messages[0]
    }
  }
  return errors
}

async function submit(): Promise<void> {
  submitted.value = true
  formError.value = ''
  if (rowErrors.value.some(Boolean) || noSuppliers.value || isSubmitting.value) {
    return
  }
  isSubmitting.value = true
  try {
    await sendRfq(lines.value)
    showSuccess.value = true
    // Sent: start over, so closing the dialog cannot send the same request twice.
    rows.splice(0, rows.length, { id: nextId++, part: null, quantity: 1 })
    submitted.value = false
  } catch (caught) {
    if (caught instanceof ApiError && caught.code === 'no_eligible_suppliers') {
      preview.value = {
        eligible_suppliers: 0,
        blocking_parts: caught.field<RfqPreview['blocking_parts']>('blocking_parts') ?? [],
        no_single_supplier: Boolean(caught.field('no_single_supplier')),
      }
    } else if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length) {
      serverErrors.value = readLineErrors(caught)
      formError.value = Object.keys(serverErrors.value).length ? '' : errorMessage(caught)
    } else {
      formError.value = errorMessage(caught)
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <PageHero
    :title="t('quotes.request.title')"
    :breadcrumbs="[
      { label: t('nav.home'), to: { name: 'home' } },
      { label: t('nav.quoteRequest') },
    ]"
  />

  <form
    class="mx-auto mt-10 flex w-full max-w-[767px] flex-col gap-8 px-4 sm:mt-16 sm:px-6 lg:px-4"
    novalidate
    @submit.prevent="submit"
  >
    <section
      class="flex flex-col items-start gap-8 rounded-xl border border-line bg-white px-4 py-4 sm:px-6"
      aria-labelledby="quote-request-heading"
    >
      <h2 id="quote-request-heading" class="text-h3 text-pretty text-ink">
        {{ t('quotes.request.heading') }}
      </h2>

      <ul class="flex w-full flex-col gap-6">
        <li
          v-for="(row, index) in rows"
          :key="row.id"
          class="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-8"
        >
          <div class="min-w-0 flex-1">
            <PartPicker
              v-model="row.part"
              :label="t('quotes.request.part')"
              :placeholder="t('quotes.request.partPlaceholder')"
              :error="rowErrors[index]"
            />
          </div>
          <div class="flex items-end gap-3">
            <div class="flex flex-col gap-2">
              <span :id="`quote-qty-${row.id}`" class="text-body-sm text-ink">
                {{ t('quotes.request.quantity') }}
              </span>
              <QuantityStepper
                v-model="row.quantity"
                variant="surface"
                :min="1"
                :max="MAX_QUANTITY"
                :label="`${t('quotes.request.quantity')} ${index + 1}`"
                class="h-12! border-line! px-2! py-1!"
              />
            </div>
            <button
              v-if="rows.length > 1"
              type="button"
              class="grid size-12 place-items-center rounded-xl text-secondary transition-colors hover:bg-error/10 hover:text-error"
              :aria-label="t('quotes.request.removeRow', { index: index + 1 })"
              @click="removeRow(index)"
            >
              <DeleteIcon class="size-5" aria-hidden="true" />
            </button>
          </div>
        </li>
      </ul>

      <BaseButton v-if="rows.length < MAX_ROWS" variant="soft" @click="addRow">
        <template #icon><AddIcon class="size-5" aria-hidden="true" /></template>
        {{ t('quotes.request.more') }}
      </BaseButton>
      <p v-else class="text-body-sm text-secondary">
        {{ t('quotes.request.maxRows', { count: MAX_ROWS }) }}
      </p>
    </section>

    <p v-if="isPreviewing" class="text-body-sm text-secondary" role="status">
      {{ t('quotes.request.checking') }}
    </p>
    <p
      v-else-if="preview && preview.eligible_suppliers > 0"
      class="flex items-center gap-2 rounded-xl bg-success/10 p-3 text-body-md text-ink"
      role="status"
    >
      <InfoIcon class="size-5 shrink-0 text-success" aria-hidden="true" />
      {{ t('quotes.request.eligible', { count: preview.eligible_suppliers }) }}
    </p>
    <p
      v-else-if="noSuppliers"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{
        preview?.no_single_supplier
          ? t('quotes.request.noSingleSupplier')
          : t('quotes.request.blockingParts')
      }}
    </p>
    <p
      v-if="formError"
      class="flex items-center gap-2 rounded-xl bg-error/10 p-3 text-body-md text-ink"
      role="alert"
    >
      <AlertIcon class="size-5 shrink-0 text-error" aria-hidden="true" />
      {{ formError }}
    </p>

    <BaseButton type="submit" block :loading="isSubmitting" :disabled="noSuppliers">
      {{ t('quotes.request.submit') }}
    </BaseButton>
  </form>

  <QuoteSuccessModal
    v-model:open="showSuccess"
    :message="t('quotes.request.success')"
    :action-label="t('quotes.request.track')"
    :to="{ name: 'quotes' }"
  />
</template>
