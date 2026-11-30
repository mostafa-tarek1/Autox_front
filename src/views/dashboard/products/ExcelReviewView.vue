<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import DeleteIcon from '@/assets/icons/delete-01--stroke-rounded.svg'

import FocusPageHeader from '@/components/dashboard/products/FocusPageHeader.vue'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import { useSupplierProducts } from '@/components/dashboard/products/useSupplierProducts'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import PriceTag from '@/components/ui/PriceTag.vue'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { excelImportRows } from '@/mocks/dashboard-products'

/**
 * "مراجعة نتائج Excel" (976:9925): numbered rows read from the uploaded file, rows with errors in
 * red and listed on top, each row removable, then confirmed in one go.
 */
const { t } = useI18n()
const localized = useLocalizedText()
const router = useRouter()
const store = useSupplierProducts()

const PAGE_SIZE = 10
const page = ref(1)
const isSuccessOpen = ref(false)

/**
 * Rows keep their line in the sheet so the error list matches what the supplier sees in Excel: row 1
 * is the heading, so the first part is row 2 (as the API reports it).
 */
const FIRST_DATA_ROW = 2
const rows = ref(excelImportRows.map((row, index) => ({ ...row, number: index + FIRST_DATA_ROW })))
const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))
const visible = computed(() =>
  rows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)
const invalidNumbers = computed(() =>
  rows.value.filter((row) => row.invalid).map((row) => row.number),
)

function removeRow(number: number): void {
  rows.value = rows.value.filter((row) => row.number !== number)
  page.value = Math.min(page.value, totalPages.value)
}

function confirm(): void {
  store.addFromExcel(rows.value)
  isSuccessOpen.value = true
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
        <BaseButton class="px-10" @click="confirm">{{
          t('dashboard.products.confirmAdd')
        }}</BaseButton>
      </template>
    </FocusPageHeader>

    <section
      class="flex flex-col gap-6 rounded-3xl bg-white p-5 shadow-card sm:p-8"
      aria-labelledby="excel-count"
    >
      <p class="flex flex-wrap items-center gap-x-6 gap-y-1 text-body-md">
        <span id="excel-count" class="text-primary">
          {{ t('dashboard.products.excelCount', { count: rows.length }) }}
        </span>
        <span v-if="invalidNumbers.length" class="text-error" role="alert">
          {{ t('dashboard.products.excelErrors', { rows: invalidNumbers.join(', ') }) }}
        </span>
      </p>
      <ul class="-mx-3 flex flex-col">
        <li
          v-for="row in visible"
          :key="row.number"
          class="flex flex-col gap-2 border-b border-line p-4 transition-colors hover:bg-surface md:grid md:min-h-[69px] md:grid-cols-[2rem_1.2fr_2fr_0.7fr_0.7fr_1fr_36px] md:items-center md:gap-6 xl:grid-cols-[24px_178px_260px_99px_80px_156px_36px] xl:gap-12"
        >
          <span :class="cell">
            <span :class="cellLabel">#</span>
            <span class="text-body-sm text-ink tabular-nums">{{ row.number }}</span>
          </span>
          <!-- Phones: label and value per row; from md the values sit in columns, proportional until
            xl where the design's pixel widths fit. -->
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.partNumber') }}</span>
            <span
              class="text-body-sm rtl:text-right"
              :class="row.invalid ? 'text-error' : 'text-ink'"
              dir="ltr"
              >{{ row.partNumber }}</span
            >
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.name') }}</span>
            <span class="text-body-sm text-ink">{{ localized(row.name) }}</span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.type') }}</span>
            <span class="text-body-sm text-ink">{{ t(`catalog.partTypes.${row.type}`) }}</span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.quantity') }}</span>
            <span class="text-body-sm text-ink tabular-nums">
              <template v-if="row.quantity !== null">{{ row.quantity }}</template>
              <span v-else class="text-secondary">{{ t('dashboard.products.quantityUnset') }}</span>
            </span>
          </span>
          <span :class="cell">
            <span :class="cellLabel">{{ t('dashboard.products.columns.price') }}</span>
            <PriceTag :amount="row.price" decimals class="text-h4 text-ink" />
          </span>
          <button
            type="button"
            class="grid size-9 place-items-center self-end rounded-lg bg-surface p-2 text-error transition-colors hover:bg-error/10 md:self-auto"
            :aria-label="t('dashboard.products.deleteRow', { row: row.number })"
            @click="removeRow(row.number)"
          >
            <DeleteIcon class="size-5" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <BasePagination v-model="page" :total="totalPages" class="self-center" />
    </section>

    <ProductsSuccessModal
      v-model:open="isSuccessOpen"
      :message="t('dashboard.products.addedSuccess')"
      @closed="router.push({ name: 'dashboard-products' })"
    />
  </div>
</template>
